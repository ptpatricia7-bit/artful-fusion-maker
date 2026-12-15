import { AI_NOT_CONFIGURED_MESSAGE, falSpeech, kokoroVoice } from "@/lib/fal-ai.server";

export type SpeechConfig = {
  apiKey: string;
  voice: string;
};

/** Corpo do Kokoro (fal.ai) em português brasileiro. */
export function speechBody(config: SpeechConfig, text: string) {
  return { prompt: text, voice: kokoroVoice(config.voice) };
}

function audioContentType(upstream: Response, audioUrl: string): string {
  const header = upstream.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (header?.startsWith("audio/")) return header;
  if (/\.mp3(\?|$)/i.test(audioUrl)) return "audio/mpeg";
  if (/\.ogg(\?|$)/i.test(audioUrl)) return "audio/ogg";
  return "audio/wav";
}

/**
 * Gera a fala no Kokoro da fal.ai com a chave própria (FAL_KEY) e
 * repassa os bytes do áudio, que é o formato que o front consome
 * (blob audio/*). Sucesso: Response de áudio. Falha: JSON { erro }.
 */
export async function requestSpeech(
  config: SpeechConfig,
  text: string,
  fetchImpl?: typeof fetch,
): Promise<Response> {
  if (!config.apiKey) {
    return Response.json({ erro: AI_NOT_CONFIGURED_MESSAGE }, { status: 503 });
  }
  const result = await falSpeech(
    { texto: text, voz: config.voice },
    { apiKey: config.apiKey, ...(fetchImpl ? { fetchImpl } : {}) },
  );
  if (!result.ok) {
    return Response.json({ erro: result.erro }, { status: result.status === 429 ? 429 : 502 });
  }
  let upstream: Response;
  try {
    upstream = await (fetchImpl ?? fetch)(result.audioUrl, {
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    return Response.json(
      { erro: "Não foi possível gerar o áudio agora. Tente novamente." },
      { status: 502 },
    );
  }
  if (!upstream.ok || !upstream.body) {
    await upstream.text().catch(() => "");
    return Response.json(
      { erro: "Não foi possível gerar o áudio agora. Tente novamente." },
      { status: 502 },
    );
  }
  return new Response(upstream.body, {
    headers: {
      "Content-Type": audioContentType(upstream, result.audioUrl),
      "Cache-Control": "private, no-store",
    },
  });
}
