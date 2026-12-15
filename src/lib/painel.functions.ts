import { createServerFn } from "@tanstack/react-start";
import { requireAuthenticatedUser } from "@/lib/authenticated-server.middleware";
import { buildPainelStatus, usageMonth } from "@/lib/painel-status";

/** Assinatura e créditos da própria usuária logada (RLS + filtro por user_id). */
export const meuPainelStatus = createServerFn({ method: "GET" })
  .middleware([requireAuthenticatedUser])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data: isAdmin }, { data: subscription }, { data: usage }] = await Promise.all([
      supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
      supabase
        .from("user_subscriptions")
        .select("status, current_period_end, plan_id")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("ai_monthly_usage")
        .select("credits_used")
        .eq("user_id", userId)
        .eq("usage_month", usageMonth())
        .maybeSingle(),
    ]);

    let planName: string | null = null;
    if (subscription?.plan_id) {
      const { data: plan } = await supabase
        .from("subscription_plans")
        .select("name, billing_months")
        .eq("id", subscription.plan_id)
        .maybeSingle();
      if (plan) {
        planName =
          plan.billing_months >= 3
            ? "Trimestral"
            : plan.billing_months === 1
              ? "Mensal"
              : plan.name;
      }
    }

    return buildPainelStatus({
      admin: Boolean(isAdmin),
      subscription: subscription
        ? { status: subscription.status, current_period_end: subscription.current_period_end }
        : null,
      planName,
      creditsUsed: usage?.credits_used ?? 0,
    });
  });
