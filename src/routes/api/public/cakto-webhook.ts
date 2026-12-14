import { createFileRoute } from "@tanstack/react-router";
import {
  caktoCancellationOutcome,
  caktoPeriodEnd,
  classifyCaktoEvent,
  verifyCaktoDelivery,
} from "@/lib/cakto-events";

// Webhook da Cakto: recebe avisos de venda e ativa/cancela assinaturas.
// Segurança: assinatura HMAC-SHA256 (X-Cakto-Signature) ou campo `secret` no corpo,
// ambos comparados com CAKTO_WEBHOOK_SECRET. Nunca retorna dados pessoais.

const PLAN_BY_PRODUCT_ID: Record<string, number> = {
  "a9702c53-bf93-4d3e-ad9e-c3f8d0228781": 3700, // Mensal R$ 37
  "aa27e750-89a2-4f4c-b5fb-235651a94e18": 9700, // Trimestral R$ 97
  "c643f676-1601-4371-a8a1-d30bfb29a76d": 69800, // Anual R$ 698
};

function pick(obj: unknown, paths: string[][]): string | undefined {
  for (const path of paths) {
    let cur: unknown = obj;
    for (const key of path) {
      if (cur == null || typeof cur !== "object") {
        cur = undefined;
        break;
      }
      cur = (cur as Record<string, unknown>)[key];
    }
    if (typeof cur === "string" && cur.trim()) return cur.trim();
  }
  return undefined;
}

function pickNumber(obj: unknown, paths: string[][]): number | undefined {
  for (const path of paths) {
    let cur: unknown = obj;
    for (const key of path) {
      if (cur == null || typeof cur !== "object") {
        cur = undefined;
        break;
      }
      cur = (cur as Record<string, unknown>)[key];
    }
    if (typeof cur === "number" && Number.isFinite(cur)) return Math.round(cur * 100);
    if (typeof cur === "string" && cur.trim()) {
      const n = Number(cur.replace(/[^\d.,-]/g, "").replace(",", "."));
      if (Number.isFinite(n)) return Math.round(n * 100);
    }
  }
  return undefined;
}

export const Route = createFileRoute("/api/public/cakto-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["CAKTO_WEBHOOK_SECRET"];
        if (!secret) return new Response("Webhook não configurado.", { status: 503 });

        const rawBody = await request.text();

        // Verificação do remetente: assinatura HMAC ou campo secret no corpo.
        const signatureHeader = request.headers.get("x-cakto-signature") ?? "";
        const timestamp = request.headers.get("x-cakto-timestamp");
        if (timestamp) {
          const ts = Number(timestamp);
          if (Number.isFinite(ts) && Math.abs(Date.now() / 1000 - ts) > 300) {
            // Responde 200 sem processar, para a Cakto não bloquear o salvamento.
            return Response.json({ ok: true });
          }
        }

        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(rawBody) as Record<string, unknown>;
        } catch {
          // Teste de conexão sem corpo JSON: confirma recebimento sem processar nada.
          return Response.json({ ok: true });
        }

        const verified = await verifyCaktoDelivery({
          secret,
          rawBody,
          signatureHeader,
          timestampHeader: timestamp,
          bodySecret: payload["secret"],
        });
        if (!verified) {
          // Avisos sem assinatura válida são ignorados (nada é gravado nem liberado),
          // mas respondemos 200 para o teste de "Salvar" da Cakto não falhar.
          console.warn("[cakto-webhook] aviso ignorado: assinatura não confere");
          return Response.json({ ok: true });
        }

        const event = String(payload["event"] ?? "desconhecido");
        const data = (payload["data"] ?? payload) as Record<string, unknown>;
        const email = pick(data, [
          ["customer", "email"],
          ["customer_email"],
          ["email"],
          ["buyer", "email"],
          ["client", "email"],
        ])?.toLowerCase();
        const orderId = pick(data, [
          ["id"],
          ["order_id"],
          ["orderId"],
          ["transaction_id"],
          ["refId"],
        ]);
        const productId = pick(data, [
          ["product", "id"],
          ["product_id"],
          ["productId"],
          ["offer", "id"],
        ]);
        const productName = pick(data, [
          ["product", "name"],
          ["product_name"],
          ["productName"],
          ["offer", "name"],
        ]);
        const paymentMethod = pick(data, [
          ["payment_method"],
          ["paymentMethod"],
          ["payment", "method"],
        ]);
        const amountCents = pickNumber(data, [["amount"], ["total"], ["value"], ["price"]]);

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const action = classifyCaktoEvent(event);

        // Deduplicação: retentativas/reenvios da Cakto trazem o mesmo
        // data.id + evento. Um evento já processado nunca é reaplicado
        // (não estende o período em duplicidade); um ainda não processado
        // (ex.: compradora sem conta na primeira entrega) é reaproveitado.
        let eventRowId: string | undefined;
        if (orderId) {
          const { data: duplicate } = await supabaseAdmin
            .from("cakto_events")
            .select("id, processed")
            .eq("provider_order_id", orderId)
            .eq("event", event)
            .order("received_at", { ascending: true })
            .limit(1)
            .maybeSingle();
          if (duplicate?.processed) return Response.json({ ok: true, duplicate: true });
          eventRowId = duplicate?.id;
        }

        if (!eventRowId) {
          const { data: inserted, error: insertError } = await supabaseAdmin
            .from("cakto_events")
            .insert({
              event,
              provider_order_id: orderId ?? null,
              customer_email: email ?? null,
              amount_cents: amountCents ?? null,
              payment_method: paymentMethod ?? null,
              product_id: productId ?? null,
              product_name: productName ?? null,
              payload: JSON.parse(rawBody),
            })
            .select("id")
            .single();
          if (insertError) {
            // Corrida entre duas entregas simultâneas: o índice único
            // (provider_order_id, event) rejeita a segunda; reaproveita a
            // linha existente em vez de falhar.
            if (insertError.code === "23505" && orderId) {
              const { data: existingRow } = await supabaseAdmin
                .from("cakto_events")
                .select("id, processed")
                .eq("provider_order_id", orderId)
                .eq("event", event)
                .order("received_at", { ascending: true })
                .limit(1)
                .maybeSingle();
              if (existingRow?.processed) return Response.json({ ok: true, duplicate: true });
              eventRowId = existingRow?.id;
            }
            if (!eventRowId) {
              console.error("[cakto-webhook] falha ao registrar evento", insertError.message);
              return new Response("Erro interno.", { status: 500 });
            }
          } else {
            eventRowId = inserted.id;
          }
        }

        let processed = action === "ignore";
        if (action !== "ignore" && email) {
          try {
            processed = await applySubscriptionChange({
              email,
              productId,
              amountCents,
              orderId,
              action,
            });
          } catch (err) {
            console.error("[cakto-webhook] falha ao aplicar assinatura", err);
          }
        }

        if (processed && eventRowId) {
          await supabaseAdmin.from("cakto_events").update({ processed: true }).eq("id", eventRowId);
        }

        return Response.json({ ok: true });
      },
    },
  },
});

async function applySubscriptionChange(args: {
  email: string;
  productId?: string | undefined;
  amountCents?: number | undefined;
  orderId?: string | undefined;
  action: "activate" | "revoke" | "cancel_at_period_end";
}): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  // Localiza o usuário pelo e-mail da compra.
  const { data: usersData, error: usersError } = await supabaseAdmin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (usersError) throw usersError;
  const user = usersData.users.find((u) => u.email?.toLowerCase() === args.email);
  if (!user) return false; // comprador ainda não criou conta; evento fica registrado

  const { data: existing } = await supabaseAdmin
    .from("user_subscriptions")
    .select("id, plan_id, status, current_period_start, current_period_end")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const permanent = existing?.status === "active" && existing.current_period_end === null;

  if (args.action === "revoke") {
    // Reembolso/chargeback corta o acesso, mas nunca o acesso permanente
    // (ex.: Indica Vizinho), que não veio desta compra.
    if (!existing || permanent) return true;
    const { error } = await supabaseAdmin
      .from("user_subscriptions")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("id", existing.id);
    if (error) throw error;
    return true;
  }

  if (args.action === "cancel_at_period_end") {
    // Cancelar a renovação não corta o período já pago: o acesso continua
    // até current_period_end e simplesmente não renova.
    const outcome = caktoCancellationOutcome(existing, new Date());
    if (outcome !== "mark_cancelled" || !existing) return true;
    const { error } = await supabaseAdmin
      .from("user_subscriptions")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("id", existing.id);
    if (error) throw error;
    return true;
  }

  if (permanent) return true;

  // Identifica o plano pelo produto da Cakto (id → preço) ou pelo valor pago.
  const priceCents = (args.productId && PLAN_BY_PRODUCT_ID[args.productId]) || args.amountCents;
  let planId: string | undefined;
  let billingMonths: number | undefined;
  if (priceCents) {
    const { data: plan } = await supabaseAdmin
      .from("subscription_plans")
      .select("id, billing_months")
      .eq("price_cents", priceCents)
      .eq("active", true)
      .limit(1)
      .maybeSingle();
    if (plan) {
      planId = plan.id;
      billingMonths = plan.billing_months;
    }
  }
  if (!planId && existing?.plan_id) {
    // Plano não identificado pelo evento: mantém o plano atual e seu ciclo.
    planId = existing.plan_id;
    const { data: plan } = await supabaseAdmin
      .from("subscription_plans")
      .select("billing_months")
      .eq("id", planId)
      .maybeSingle();
    billingMonths = plan?.billing_months;
  }
  if (!planId || !billingMonths) return false;

  const now = new Date();
  const end = caktoPeriodEnd({
    eventAt: now,
    billingMonths,
    existingStatus: existing?.status,
    existingPeriodEnd: existing?.current_period_end,
  });
  if (!end) return true;

  const extending =
    existing?.status === "active" &&
    existing.current_period_end &&
    new Date(existing.current_period_end).getTime() > now.getTime();

  const row = {
    plan_id: planId,
    status: "active",
    provider: "cakto",
    provider_subscription_id: args.orderId ?? null,
    current_period_start:
      extending && existing.current_period_start
        ? existing.current_period_start
        : now.toISOString(),
    current_period_end: end.toISOString(),
    updated_at: now.toISOString(),
  };

  if (existing) {
    const { error } = await supabaseAdmin
      .from("user_subscriptions")
      .update(row)
      .eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabaseAdmin
      .from("user_subscriptions")
      .insert({ ...row, user_id: user.id });
    if (error) throw error;
  }
  return true;
}
