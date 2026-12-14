import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  addMonthsClamped,
  caktoCancellationOutcome,
  caktoEventKey,
  caktoPeriodEnd,
  classifyCaktoEvent,
  verifyCaktoDelivery,
} from "../src/lib/cakto-events";

describe("classificação exata de eventos Cakto", () => {
  it("ativa/estende compra, renovação, reativação e recuperação", () => {
    for (const event of [
      "purchase_approved",
      "subscription_renewed",
      "subscription_resumed",
      "subscription_late_recovered",
    ]) {
      expect(classifyCaktoEvent(event)).toBe("activate");
    }
  });

  it("revoga só reembolso efetivado e chargeback", () => {
    expect(classifyCaktoEvent("refund")).toBe("revoke");
    expect(classifyCaktoEvent("chargeback")).toBe("revoke");
  });

  it("cancelamento mantém acesso até o fim do período pago", () => {
    expect(classifyCaktoEvent("subscription_canceled")).toBe("cancel_at_period_end");
  });

  it("ignora eventos que não mudam acesso, sem cair em substring", () => {
    for (const event of [
      "refund_requested",
      "pix_expirado",
      "subscription_paused",
      "subscription_late",
      "subscription_renewal_refused",
      "subscription_created",
      "pix_gerado",
      "purchase_refused",
      "checkout_abandonment",
      "desconhecido",
    ]) {
      expect(classifyCaktoEvent(event)).toBe("ignore");
    }
  });
});

describe("deduplicação por data.id + evento", () => {
  it("mesma entrega gera a mesma chave; evento diferente, chave diferente", () => {
    expect(caktoEventKey("order-1", "subscription_renewed")).toBe(
      caktoEventKey("order-1", "subscription_renewed"),
    );
    expect(caktoEventKey("order-1", "subscription_renewed")).not.toBe(
      caktoEventKey("order-1", "refund"),
    );
    expect(caktoEventKey("order-2", "subscription_renewed")).not.toBe(
      caktoEventKey("order-1", "subscription_renewed"),
    );
    expect(caktoEventKey(null, "purchase_approved")).toBeNull();
  });

  it("migração cria índice único parcial e colapsa duplicados", () => {
    const migration = readFileSync(
      new URL("../drizzle/migrations/0015_cakto_events_dedupe.sql", import.meta.url),
      "utf8",
    );
    expect(migration).toContain("CREATE UNIQUE INDEX IF NOT EXISTS");
    expect(migration).toContain("(provider_order_id, event)");
    expect(migration).toContain("WHERE provider_order_id IS NOT NULL");
  });
});

describe("verificação de origem", () => {
  const secret = "segredo-de-teste";
  const rawBody = JSON.stringify({ event: "purchase_approved", data: { id: "order-1" } });
  const timestamp = "1797214768";

  async function sign(data: string): Promise<string> {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
    return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  it("aceita HMAC de {timestamp}.{corpo}", async () => {
    const signature = await sign(`${timestamp}.${rawBody}`);
    await expect(
      verifyCaktoDelivery({
        secret,
        rawBody,
        signatureHeader: `v1=${signature}`,
        timestampHeader: timestamp,
        bodySecret: undefined,
      }),
    ).resolves.toBe(true);
  });

  it("rejeita corpo adulterado e assinatura de outro segredo", async () => {
    const signature = await sign(`${timestamp}.${rawBody}`);
    await expect(
      verifyCaktoDelivery({
        secret,
        rawBody: rawBody.replace("order-1", "order-2"),
        signatureHeader: `v1=${signature}`,
        timestampHeader: timestamp,
        bodySecret: undefined,
      }),
    ).resolves.toBe(false);
    await expect(
      verifyCaktoDelivery({
        secret: "outro-segredo",
        rawBody,
        signatureHeader: `v1=${signature}`,
        timestampHeader: timestamp,
        bodySecret: undefined,
      }),
    ).resolves.toBe(false);
  });

  it("mantém fallback do secret no corpo e do HMAC só do corpo", async () => {
    await expect(
      verifyCaktoDelivery({
        secret,
        rawBody,
        signatureHeader: null,
        timestampHeader: null,
        bodySecret: secret,
      }),
    ).resolves.toBe(true);
    const legacy = await sign(rawBody);
    await expect(
      verifyCaktoDelivery({
        secret,
        rawBody,
        signatureHeader: `v1=${legacy}`,
        timestampHeader: timestamp,
        bodySecret: undefined,
      }),
    ).resolves.toBe(true);
    await expect(
      verifyCaktoDelivery({
        secret,
        rawBody,
        signatureHeader: null,
        timestampHeader: null,
        bodySecret: "errado",
      }),
    ).resolves.toBe(false);
  });
});

describe("período concedido", () => {
  it("renovação antecipada estende a partir do fim já pago, sem encurtar", () => {
    const end = caktoPeriodEnd({
      eventAt: new Date("2026-12-20T12:00:00Z"),
      billingMonths: 1,
      existingStatus: "active",
      existingPeriodEnd: "2027-01-04T23:33:15Z",
    });
    expect(end?.toISOString()).toBe("2027-02-04T23:33:15.000Z");
  });

  it("compra nova conta a partir do evento; trimestral soma 3 meses", () => {
    const end = caktoPeriodEnd({
      eventAt: new Date("2026-12-13T22:20:00Z"),
      billingMonths: 3,
      existingStatus: undefined,
      existingPeriodEnd: undefined,
    });
    expect(end?.toISOString()).toBe("2027-03-13T22:20:00.000Z");
  });

  it("acesso permanente nunca é encurtado", () => {
    expect(
      caktoPeriodEnd({
        eventAt: new Date("2026-12-13T22:20:00Z"),
        billingMonths: 1,
        existingStatus: "active",
        existingPeriodEnd: null,
      }),
    ).toBeNull();
  });

  it("soma de meses respeita o fim do mês", () => {
    expect(addMonthsClamped(new Date("2027-01-31T12:00:00Z"), 1).getDate()).toBe(28);
  });
});

describe("cancelamento", () => {
  const now = new Date("2026-12-20T12:00:00Z");

  it("mantém até o fim do período pago e protege acesso permanente", () => {
    expect(
      caktoCancellationOutcome(
        { status: "active", current_period_end: "2027-01-04T23:33:15Z" },
        now,
      ),
    ).toBe("keep_until_period_end");
    expect(caktoCancellationOutcome({ status: "active", current_period_end: null }, now)).toBe(
      "keep_until_period_end",
    );
  });

  it("marca cancelled quando não há período pago restante", () => {
    expect(
      caktoCancellationOutcome(
        { status: "active", current_period_end: "2026-12-01T00:00:00Z" },
        now,
      ),
    ).toBe("mark_cancelled");
    expect(caktoCancellationOutcome(null, now)).toBe("no_subscription");
  });
});
