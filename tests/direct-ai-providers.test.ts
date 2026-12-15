import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  AI_NOT_CONFIGURED_MESSAGE,
  VIDEO_SPEECH_UNAVAILABLE_MESSAGE,
  geminiApiKey,
  geminiGenerateContent,
  geminiGroundingSources,
  geminiImageModel,
  geminiResponseImage,
  geminiResponseText,
  geminiTextModel,
  geminiTtsModel,
  parseImageDataUrl,
} from "../src/lib/gemini.server";
import {
  pcmToWav,
  requestSpeech,
  speechAudioFromResponse,
  speechBody,
} from "../src/lib/speech/speech-request.server";

describe("Provedor direto de IA (Gemini com chave própria)", () => {
  it("sem GEMINI_API_KEY devolve erro amigável sem chamar a rede", async () => {
    expect(geminiApiKey({})).toBeNull();
    expect(geminiApiKey({ GEMINI_API_KEY: "  " })).toBeNull();
    const fetchImpl = vi.fn();
    const result = await geminiGenerateContent({
      model: "gemini-2.5-flash",
      body: {},
      apiKey: null,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result).toEqual({ ok: false, erro: AI_NOT_CONFIGURED_MESSAGE });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("usa modelos padrão e aceita troca por variável de ambiente", () => {
    expect(geminiTextModel({})).toBe("gemini-2.5-flash");
    expect(geminiImageModel({})).toBe("gemini-2.5-flash-image");
    expect(geminiTtsModel({})).toBe("gemini-2.5-flash-preview-tts");
    expect(geminiTextModel({ GEMINI_TEXT_MODEL: "gemini-2.5-pro" })).toBe("gemini-2.5-pro");
    // Valor inválido (ex.: com barra) cai para o padrão em vez de quebrar a URL.
    expect(geminiTextModel({ GEMINI_TEXT_MODEL: "../outro" })).toBe("gemini-2.5-flash");
  });

  it("chama generateContent com a chave no header x-goog-api-key", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({
        candidates: [{ content: { parts: [{ text: "Roteiro pronto" }] } }],
      }),
    );
    const result = await geminiGenerateContent({
      model: "gemini-2.5-flash",
      body: { contents: [{ role: "user", parts: [{ text: "oi" }] }] },
      apiKey: "chave-de-teste",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(geminiResponseText(result.json)).toBe("Roteiro pronto");
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    );
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("chave-de-teste");
  });

  it("erro do provedor vira mensagem amigável sem vazar o corpo", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({ error: { message: "detalhe interno secreto" } }, { status: 403 }),
    );
    const result = await geminiGenerateContent({
      model: "gemini-2.5-flash",
      body: {},
      apiKey: "chave-de-teste",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.erro).not.toContain("detalhe interno secreto");
      expect(result.erro).not.toContain("chave-de-teste");
    }
    const limited = await geminiGenerateContent({
      model: "gemini-2.5-flash",
      body: {},
      apiKey: "chave-de-teste",
      fetchImpl: (async () => new Response("x", { status: 429 })) as typeof fetch,
    });
    expect(limited.ok).toBe(false);
    if (!limited.ok) expect(limited.erro).toContain("Muitos pedidos");
  });

  it("extrai imagem inline e fontes da busca", () => {
    const json = {
      candidates: [
        {
          content: {
            parts: [
              { text: "pronto" },
              { inlineData: { mimeType: "image/png", data: "aGVsbG8=" } },
            ],
          },
          groundingMetadata: {
            groundingChunks: [
              { web: { uri: "https://exemplo.com/a" } },
              { web: { uri: "https://exemplo.com/a" } },
              { web: { uri: "https://exemplo.com/b" } },
            ],
          },
        },
      ],
    };
    expect(geminiResponseImage(json)).toEqual({ mimeType: "image/png", data: "aGVsbG8=" });
    expect(geminiGroundingSources(json)).toEqual([
      "https://exemplo.com/a",
      "https://exemplo.com/b",
    ]);
  });

  it("separa data URL de imagem para inlineData", () => {
    expect(parseImageDataUrl("data:image/jpeg;base64,YQ==")).toEqual({
      mimeType: "image/jpeg",
      data: "YQ==",
    });
    expect(parseImageDataUrl("https://exemplo.com/foto.jpg")).toBeNull();
  });
});

describe("Áudio direto do Gemini (TTS)", () => {
  it("monta o corpo com voz e modalidade de áudio", () => {
    const body = speechBody({ apiKey: "x", voice: "Kore" }, "Olá, meninas!");
    expect(body.generationConfig.responseModalities).toEqual(["AUDIO"]);
    expect(body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe(
      "Kore",
    );
    expect(body.contents[0]!.parts[0]!.text).toBe("Olá, meninas!");
  });

  it("envolve o PCM do TTS em WAV que o front já consome", () => {
    const pcm = new Uint8Array([0, 0, 255, 127]);
    const wav = pcmToWav(pcm, 24000);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe("RIFF");
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe("WAVE");
    expect(wav.length).toBe(44 + pcm.length);

    const json = {
      candidates: [
        {
          content: {
            parts: [
              {
                inlineData: {
                  mimeType: "audio/L16;codec=pcm;rate=24000",
                  data: Buffer.from(pcm).toString("base64"),
                },
              },
            ],
          },
        },
      ],
    };
    const audio = speechAudioFromResponse(json);
    expect(audio).not.toBeNull();
    expect(String.fromCharCode(...audio!.slice(0, 4))).toBe("RIFF");
  });

  it("sem chave, o áudio devolve erro amigável sem chamar a rede", async () => {
    const fetchImpl = vi.fn();
    const res = await requestSpeech(
      { apiKey: "", voice: "Kore" },
      "Olá!",
      fetchImpl as unknown as typeof fetch,
    );
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ erro: AI_NOT_CONFIGURED_MESSAGE });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("Sem gateway do Lovable nas ferramentas", () => {
  const files = [
    "../src/lib/ai.functions.ts",
    "../src/lib/video-motion.functions.ts",
    "../src/lib/gemini.server.ts",
    "../src/lib/speech/speech-request.server.ts",
    "../src/routes/api/audio.ts",
  ];
  it.each(files)("%s não referencia o gateway nem a chave do Lovable", (file) => {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    expect(source).not.toContain("ai.gateway.lovable.dev");
    expect(source).not.toContain("LOVABLE_API_KEY");
    expect(source).not.toContain("@lovable.dev/ai-gateway");
  });

  it("vídeo com fala avisa indisponibilidade sem reservar créditos", () => {
    const motion = readFileSync(
      new URL("../src/lib/video-motion.functions.ts", import.meta.url),
      "utf8",
    );
    const ai = readFileSync(new URL("../src/lib/ai.functions.ts", import.meta.url), "utf8");
    expect(motion).toContain("VIDEO_SPEECH_UNAVAILABLE_MESSAGE");
    expect(motion).not.toContain("reserveAiCredits");
    expect(ai).toContain("VIDEO_SPEECH_UNAVAILABLE_MESSAGE");
    expect(VIDEO_SPEECH_UNAVAILABLE_MESSAGE).toContain("Estúdio de vídeo");
    expect(VIDEO_SPEECH_UNAVAILABLE_MESSAGE).toContain("nenhum crédito foi cobrado");
  });
});
