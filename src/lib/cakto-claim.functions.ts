import { createServerFn } from "@tanstack/react-start";
import { requireAuthenticatedUser } from "@/lib/authenticated-server.middleware";
import {
  caktoCancellationOutcome,
  caktoEventKey,
  caktoPeriodEnd,
  classifyCaktoEvent,
} from "@/lib/cakto-events";

// Legacy Cakto product IDs already configured in the webhook. New products
// can also be identified by their exact amount when a matching active plan
// exists in subscription_plans.
const PRICE_BY_PRODUCT_ID: Record<string, number> = {
  "a9702c53-bf93-4d3e-ad9e-c3f8d0228781": 3700,
  "aa27e750-89a2-4f4c-b5fb-235651a94e18": 9700,
  "c643f676-1601-4371-a8a1-d30bfb29a76d": 69800,
};

/**
 * Applies Cakto events received before the buyer created her Auriluna account.
 * The authenticated user's verified e-mail is the only lookup key; the
 * browser cannot claim a purchase made with somebody else's e-mail.
 * Event classification, deduplication and period rules are shared with the
 * webhook through `@/lib/cakto-events`.
 */
export const reivindicarCompraCakto = createServerFn({ method: "POST" })
  .middleware([requireAuthenticatedUser])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.getUserById(
      context.userId,
    );
    const email = authData.user?.email?.toLowerCase();
    if (authError || !email) return { ok: false, applied: 0 };

    const { data: events, error: eventsError } = await supabaseAdmin
      .from("cakto_events")
      .select("id,event,provider_order_id,amount_cents,product_id,received_at")
      .eq("customer_email", email)
      .eq("processed", false)
      .order("received_at", { ascending: true })
      .limit(50);
    if (eventsError || !events?.length) return { ok: !eventsError, applied: 0 };

    let applied = 0;
    const seen = new Set<string>();
    for (const event of events) {
      const markProcessed = async () => {
        const { error } = await supabaseAdmin
          .from("cakto_events")
          .update({ processed: true })
          .eq("id", event.id);
        if (!error) applied += 1;
      };

      // Duplicate deliveries of the same order + event never apply twice.
      const key = caktoEventKey(event.provider_order_id, event.event);
      if (key && seen.has(key)) {
        await markProcessed();
        continue;
      }
      if (key) seen.add(key);

      const action = classifyCaktoEvent(event.event);
      if (action === "ignore") {
        await markProcessed();
        continue;
      }

      const { data: existing } = await supabaseAdmin
        .from("user_subscriptions")
        .select("id,plan_id,status,current_period_start,current_period_end")
        .eq("user_id", context.userId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const permanent = existing?.status === "active" && existing.current_period_end === null;
      const eventAt = new Date(event.received_at);

      if (action === "revoke") {
        if (existing && !permanent) {
          const { error } = await supabaseAdmin
            .from("user_subscriptions")
            .update({ status: "cancelled", updated_at: new Date().toISOString() })
            .eq("id", existing.id);
          if (error) continue;
        }
        await markProcessed();
        continue;
      }

      if (action === "cancel_at_period_end") {
        // Keep access until the paid period ends; only mark cancelled when
        // no paid period remains.
        if (caktoCancellationOutcome(existing, eventAt) === "mark_cancelled" && existing) {
          const { error } = await supabaseAdmin
            .from("user_subscriptions")
            .update({ status: "cancelled", updated_at: new Date().toISOString() })
            .eq("id", existing.id);
          if (error) continue;
        }
        await markProcessed();
        continue;
      }

      // action === "activate"
      if (permanent) {
        // Never replace permanent access (for example Indica Vizinho) with a
        // shorter Cakto period.
        await markProcessed();
        continue;
      }

      const priceCents =
        (event.product_id && PRICE_BY_PRODUCT_ID[event.product_id]) || event.amount_cents;
      let planId: string | undefined;
      let billingMonths: number | undefined;
      if (priceCents) {
        const { data: plan } = await supabaseAdmin
          .from("subscription_plans")
          .select("id,billing_months")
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
        planId = existing.plan_id;
        const { data: plan } = await supabaseAdmin
          .from("subscription_plans")
          .select("billing_months")
          .eq("id", planId)
          .maybeSingle();
        billingMonths = plan?.billing_months;
      }
      if (!planId || !billingMonths) continue;

      const end = caktoPeriodEnd({
        eventAt,
        billingMonths,
        existingStatus: existing?.status,
        existingPeriodEnd: existing?.current_period_end,
      });
      if (!end || end <= new Date()) {
        // The paid period already elapsed before the account existed.
        await markProcessed();
        continue;
      }

      const extending =
        existing?.status === "active" &&
        existing.current_period_end &&
        new Date(existing.current_period_end).getTime() > eventAt.getTime();

      const row = {
        plan_id: planId,
        status: "active",
        provider: "cakto",
        provider_subscription_id: event.provider_order_id,
        current_period_start:
          extending && existing.current_period_start
            ? existing.current_period_start
            : eventAt.toISOString(),
        current_period_end: end.toISOString(),
        updated_at: new Date().toISOString(),
      };
      const { error } = existing
        ? await supabaseAdmin.from("user_subscriptions").update(row).eq("id", existing.id)
        : await supabaseAdmin
            .from("user_subscriptions")
            .insert({ ...row, user_id: context.userId });
      if (error) continue;

      await markProcessed();
    }

    return { ok: true, applied };
  });
