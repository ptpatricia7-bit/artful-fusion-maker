import {
  AI_NOT_CONFIGURED_MESSAGE,
  geminiErrorMessage,
  geminiGenerateContent,
  geminiTtsModel,
  type GeminiResponse,
} from "@/lib/gemini.server";

export type SpeechConfig = {
  apiKey: string;
  model?: string;
  voice: string;
};

/** Corpo do generateContent do TTS direto do Gemini. */
export function speechBody(config: SpeechConfig, text: string) {
  return {
    contents: [{ role: "user", parts: [{ text }] }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: config.voice } },
      },
    },
  };
}

function base64ToBytes(base64: string): Uint8Array {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * O TTS do Gemini devolve PCM cru (16 bits, mono, normalmente 24 kHz).
 * O front consome audio/wav, então envolvemos o PCM num cabeçalho WAV.
 */
export function pcmToWav(pcm: Uint8Array, sampleRate = 24000): Uint8Array {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  const channels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  writeText(0, "RIFF");
  view.setUint32(4, 36 + pcm.length, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeText(36, "data");
  view.setUint32(40, pcm.length, true);
  const wav = new Uint8Array(44 + pcm.length);
  wav.set(new Uint8Array(header), 0);
  wav.set(pcm, 44);
  return wav;
}

function sampleRateFromMime(mimeType: string | undefined): number {
  const match = /rate=(\d+)/.exec(mimeType ?? "");
  const rate = match ? Number(match[1]) : NaN;
  return Number.isFinite(rate) && rate > 0 ? rate : 24000;
}

/** Extrai o áudio da resposta do TTS já como WAV pronto para o front. */
export function speechAudioFromResponse(json: GeminiResponse): Uint8Array | null {
  const parts = json.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    if (part.inlineData?.data) {
      const bytes = base64ToBytes(part.inlineData.data);
      const mimeType = part.inlineData.mimeType ?? "";
      // Se um dia o modelo devolver WAV/MP3 pronto, repassa como veio.
      if (/audio\/(wav|x-wav|mpeg|mp3)/i.test(mimeType)) return bytes;
      return pcmToWav(bytes, sampleRateFromMime(mimeType));
    }
  }
  return null;
}

/**
 * Gera a fala direto no Gemini com a chave própria.
 * Sucesso: Response audio/wav. Falha: Response JSON { erro } amigável.
 */
export async function requestSpeech(
  config: SpeechConfig,
  text: string,
  fetchImpl?: typeof fetch,
): Promise<Response> {
  if (!config.apiKey) {
    return Response.json({ erro: AI_NOT_CONFIGURED_MESSAGE }, { status: 503 });
  }
  const result = await geminiGenerateContent({
    model: config.model ?? geminiTtsModel(),
    body: speechBody(config, text),
    apiKey: config.apiKey,
    ...(fetchImpl ? { fetchImpl } : {}),
  });
  if (!result.ok) {
    const status = result.erro === geminiErrorMessage(429) ? 429 : 502;
    return Response.json({ erro: result.erro }, { status });
  }
  const wav = speechAudioFromResponse(result.json);
  if (!wav) {
    return Response.json(
      { erro: "Não foi possível gerar o áudio agora. Tente novamente." },
      { status: 502 },
    );
  }
  return new Response(wav.buffer as ArrayBuffer, {
    headers: { "Content-Type": "audio/wav", "Cache-Control": "private, no-store" },
  });
}
