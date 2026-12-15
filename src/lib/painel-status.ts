import { MONTHLY_AI_CREDITS } from "@/lib/ai-credits";

/** Mês de uso no mesmo critério da reserva de créditos (America/Sao_Paulo). */
export function usageMonth(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${year}-${month}-01`;
}

export type PainelStatus = {
  admin: boolean;
  plano: string | null;
  ativo: boolean;
  validade: string | null;
  creditosUsados: number;
  creditosRestantes: number;
  creditosTotal: number;
};

export function buildPainelStatus(input: {
  admin: boolean;
  subscription: { status: string; current_period_end: string | null } | null;
  planName: string | null;
  creditsUsed: number | null;
  now?: Date;
}): PainelStatus {
  const now = input.now ?? new Date();
  const end = input.subscription?.current_period_end
    ? new Date(input.subscription.current_period_end)
    : null;
  const ativo =
    input.admin ||
    (input.subscription?.status === "active" && (!end || end.getTime() > now.getTime()));
  const usados = Math.max(0, Math.min(MONTHLY_AI_CREDITS, input.creditsUsed ?? 0));
  return {
    admin: input.admin,
    plano: input.admin ? "Administradora" : ativo ? input.planName : null,
    ativo,
    validade: input.admin ? null : (input.subscription?.current_period_end ?? null),
    creditosUsados: usados,
    creditosRestantes: MONTHLY_AI_CREDITS - usados,
    creditosTotal: MONTHLY_AI_CREDITS,
  };
}
