import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { pausedAiMessage } from "@/lib/ai-control.server";
import { AI_NOT_CONFIGURED_MESSAGE, falApiKey, falText } from "@/lib/fal-ai.server";
import {
  ajudantePrompt,
  ajudanteSystemPrompt,
  createRateLimiter,
  sanitizeAjudanteHistory,
} from "@/lib/ajudante";

// Limite por IP em memória: o ajudante é gratuito para a cliente (não cobra
// créditos dela), então o teto protege o saldo da fal.ai contra abuso.
const limiter = createRateLimiter();

function clientKey(): string {
  const headers = getRequest()?.headers;
  const forwarded = headers?.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers?.get("x-real-ip")?.trim() || "sem-ip";
}

/** Chat de atendimento às clientes (pré-venda sem login). */
export const perguntarAjudante = createServerFn({ method: "POST" })
  .inputValidator(sanitizeAjudanteHistory)
  .handler(async ({ data }) => {
    if (!limiter.allow(clientKey())) {
      return {
        texto: "",
        erro: "Você fez muitas perguntas seguidas. Aguarde alguns minutos e tente de novo.",
      };
    }
    const paused = await pausedAiMessage().catch(() => null);
    if (paused) return { texto: "", erro: paused };
    const key = falApiKey();
    if (!key) return { texto: "", erro: AI_NOT_CONFIGURED_MESSAGE };

    const result = await falText(
      {
        systemPrompt: ajudanteSystemPrompt(),
        prompt: ajudantePrompt(data),
        maxTokens: 500,
      },
      { apiKey: key },
    );
    if (!result.ok) return { texto: "", erro: result.erro };
    return { texto: result.texto };
  });
