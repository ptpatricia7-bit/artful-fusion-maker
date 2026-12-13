import { MONTHLY_AI_CREDITS } from "@/lib/ai-credits";

export type AccessReservation = {
  ok: boolean;
  status: "ok" | "no_access" | "quota_exceeded" | "daily_limit" | "error";
  used: number | null;
  dailyUsed: number | null;
  erro: string | null;
};

type ReservationJson = {
  status?: string;
  used?: number;
  daily_used?: number;
};

function friendlyError(status: AccessReservation["status"]): string | null {
  if (status === "ok") return null;
  if (status === "no_access") {
    return "Seu acesso pago ainda não está ativo. Assine um plano ou aguarde a liberação do pagamento para usar as ferramentas de IA.";
  }
  if (status === "quota_exceeded") {
    return `Você usou os ${MONTHLY_AI_CREDITS} créditos de IA deste mês. O limite renova no próximo mês.`;
  }
  if (status === "daily_limit") {
    return "Você já iniciou 3 vídeos hoje. O limite será liberado amanhã, no horário de Brasília.";
  }
  return "Não foi possível validar seu acesso e seus créditos agora. Tente novamente em alguns minutos.";
}

function normalize(data: unknown): AccessReservation {
  const result = (data ?? {}) as ReservationJson;
  const status =
    result.status === "ok" ||
    result.status === "no_access" ||
    result.status === "quota_exceeded" ||
    result.status === "daily_limit"
      ? result.status
      : "error";
  return {
    ok: status === "ok",
    status,
    used: typeof result.used === "number" ? result.used : null,
    dailyUsed: typeof result.daily_used === "number" ? result.daily_used : null,
    erro: friendlyError(status),
  };
}

/** Fail closed: no paid access or no credit reservation means no AI call. */
export async function reserveAiCredits(
  userId: string,
  credits: number,
): Promise<AccessReservation> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.rpc("reserve_ai_credits", {
      p_user_id: userId,
      p_credits: credits,
      p_limit: MONTHLY_AI_CREDITS,
    });
    if (error) return normalize(null);
    return normalize(data);
  } catch {
    return normalize(null);
  }
}

export async function reserveFalVideo(userId: string, credits: number): Promise<AccessReservation> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.rpc("reserve_fal_video_with_credits", {
      p_user_id: userId,
      p_credits: credits,
      p_limit: MONTHLY_AI_CREDITS,
    });
    if (error) return normalize(null);
    return normalize(data);
  } catch {
    return normalize(null);
  }
}

/** For paid features that do not consume AI credits. */
export async function requireActiveAccess(userId: string): Promise<AccessReservation> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.rpc("has_active_tarte_access", {
      p_user_id: userId,
    });
    if (error) return normalize(null);
    return normalize({ status: data ? "ok" : "no_access" });
  } catch {
    return normalize(null);
  }
}
