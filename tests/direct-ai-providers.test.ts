import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  AI_NOT_CONFIGURED_MESSAGE,
  FAL_IMAGE_EDIT_ENDPOINT,
  FAL_IMAGE_ENDPOINT,
  FAL_SPEECH_ENDPOINT,
  FAL_TEXT_ENDPOINT,
  VIDEO_SPEECH_UNAVAILABLE_MESSAGE,
  falApiKey,
  falImageCreate,
  falImageEdit,
  falPost,
  falSpeech,
  falText,
  falTextModel,
  isImageDataUrl,
  kokoroVoice,
} from "../src/lib/fal-ai.server";
import { requestSpeech, speechBody } from "../src/lib/speech/speech-request.server";

describe("Provedor direto de IA (fal.ai com FAL_KEY)", () => {
  it("sem FAL_KEY devolve erro amigável sem chamar a rede", async () => {
    expect(falApiKey({})).toBeNull();
    expect(falApiKey({ FAL_KEY: "  " })).toBeNull();
    const fetchImpl = vi.fn();
    const result = await falText(
      { prompt: "oi" },
      { apiKey: null, fetchImpl: fetchImpl as unknown as typeof fetch },
    );
    expect(result).toEqual({ ok: false, erro: AI_NOT_CONFIGURED_MESSAGE });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("usa modelo de texto padrão e aceita troca por variável de ambiente", () => {
    expect(falTextModel({})).toBe("google/gemini-3.8-flash");
    expect(falTextModel({ FAL_TEXT_MODEL: "openai/gpt-5-mini" })).toBe("openai/gpt-5-mini");
    // Valor inválido cai para o padrão em vez de quebrar a chamada.
    expect(falTextModel({ FAL_TEXT_MODEL: "../outro" })).toBe("google/gemini-3.8-flash");
    expect(falTextModel({ FAL_TEXT_MODEL: "com espaço" })).toBe("google/gemini-3.8-flash");
  });

  it("texto chama o roteador com Authorization: Key e extrai output", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ output: "Roteiro pronto" }));
    const result = await falText(
      { prompt: "crie um roteiro", systemPrompt: "seja direta" },
      { apiKey: "chave-de-teste", fetchImpl: fetchImpl as unknown as typeof fetch },
    );
    expect(result).toEqual({ ok: true, texto: "Roteiro pronto" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(FAL_TEXT_ENDPOINT);
    expect(url).toBe("https://fal.run/openrouter/router");
    expect((init.headers as Record<string, string>)["Authorization"]).toBe("Key chave-de-teste");
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      prompt: "crie um roteiro",
      system_prompt: "seja direta",
      model: "google/gemini-3.8-flash",
    });
    expect(body).not.toHaveProperty("enable_web_search");
  });

  it("pesquisa liga enable_web_search", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({ output: "Achados\n\nFontes consultadas:\nhttps://exemplo.com" }),
    );
    const result = await falText(
      { prompt: "pesquise escova elétrica", enableWebSearch: true },
      { apiKey: "chave-de-teste", fetchImpl: fetchImpl as unknown as typeof fetch },
    );
    expect(result.ok).toBe(true);
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({ enable_web_search: true });
  });

  it("erro do provedor vira mensagem amigável sem vazar o corpo nem a chave", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({ detail: "detalhe interno secreto" }, { status: 403 }),
    );
    const result = await falPost(
      FAL_TEXT_ENDPOINT,
      {},
      { apiKey: "chave-de-teste", fetchImpl: fetchImpl as unknown as typeof fetch },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.erro).not.toContain("detalhe interno secreto");
      expect(result.erro).not.toContain("chave-de-teste");
      expect(result.status).toBe(403);
    }
    const limited = await falText(
      { prompt: "oi" },
      {
        apiKey: "chave-de-teste",
        fetchImpl: (async () => new Response("x", { status: 429 })) as typeof fetch,
      },
    );
    expect(limited.ok).toBe(false);
    if (!limited.ok) expect(limited.erro).toContain("Muitos pedidos");
  });

  it("imagem do Estúdio usa nano-banana/edit com image_urls e devolve a URL", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({ images: [{ url: "https://fal.media/resultado.png" }], description: "ok" }),
    );
    const result = await falImageEdit(
      {
        prompt: "prova virtual",
        imageUrls: ["data:image/jpeg;base64,YQ==", "data:image/png;base64,Yg=="],
      },
      { apiKey: "chave-de-teste", fetchImpl: fetchImpl as unknown as typeof fetch },
    );
    expect(result).toEqual({ ok: true, imagem: "https://fal.media/resultado.png" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(FAL_IMAGE_EDIT_ENDPOINT);
    expect(url).toBe("https://fal.run/fal-ai/nano-banana/edit");
    expect(JSON.parse(String(init.body))).toEqual({
      prompt: "prova virtual",
      image_urls: ["data:image/jpeg;base64,YQ==", "data:image/png;base64,Yg=="],
      num_images: 1,
    });
  });

  it("criativo usa nano-banana só com texto e devolve a URL", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({ images: [{ url: "https://fal.media/criativo.png" }] }),
    );
    const result = await falImageCreate(
      { prompt: "banner de escova elétrica" },
      { apiKey: "chave-de-teste", fetchImpl: fetchImpl as unknown as typeof fetch },
    );
    expect(result).toEqual({ ok: true, imagem: "https://fal.media/criativo.png" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(FAL_IMAGE_ENDPOINT);
    expect(url).toBe("https://fal.run/fal-ai/nano-banana");
    expect(JSON.parse(String(init.body))).toEqual({
      prompt: "banner de escova elétrica",
      num_images: 1,
    });
  });

  it("imagem sem URL válida vira erro amigável", async () => {
    const result = await falImageCreate(
      { prompt: "banner" },
      {
        apiKey: "chave-de-teste",
        fetchImpl: (async () => Response.json({ images: [] })) as typeof fetch,
      },
    );
    expect(result.ok).toBe(false);
  });

  it("confere data URL de imagem", () => {
    expect(isImageDataUrl("data:image/jpeg;base64,YQ==")).toBe(true);
    expect(isImageDataUrl("https://exemplo.com/foto.jpg")).toBe(false);
    expect(isImageDataUrl("data:image/jpeg;base64,")).toBe(false);
  });
});

describe("Áudio direto da fal.ai (Kokoro em português)", () => {
  it("mapeia as vozes da tela para o Kokoro", () => {
    expect(kokoroVoice("Kore")).toBe("pf_dora");
    expect(kokoroVoice("Puck")).toBe("pm_alex");
    expect(kokoroVoice("pm_santa")).toBe("pm_santa");
    expect(kokoroVoice(undefined)).toBe("pf_dora");
    expect(speechBody({ apiKey: "x", voice: "Puck" }, "Olá, meninas!")).toEqual({
      prompt: "Olá, meninas!",
      voice: "pm_alex",
    });
  });

  it("extrai a URL do áudio da resposta", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({ audio: { url: "https://fal.media/fala.wav" } }),
    );
    const result = await falSpeech(
      { texto: "Olá!", voz: "Kore" },
      { apiKey: "chave-de-teste", fetchImpl: fetchImpl as unknown as typeof fetch },
    );
    expect(result).toEqual({ ok: true, audioUrl: "https://fal.media/fala.wav" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(FAL_SPEECH_ENDPOINT);
    expect(url).toBe("https://fal.run/fal-ai/kokoro/brazilian-portuguese");
    expect(JSON.parse(String(init.body))).toEqual({ prompt: "Olá!", voice: "pf_dora" });
  });

  it("repassa os bytes do áudio com Content-Type de áudio", async () => {
    const bytes = new Uint8Array([82, 73, 70, 70]);
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ audio: { url: "https://fal.media/fala.wav" } }))
      .mockResolvedValueOnce(new Response(bytes, { headers: { "Content-Type": "audio/wav" } }));
    const res = await requestSpeech(
      { apiKey: "chave-de-teste", voice: "Kore" },
      "Olá!",
      fetchImpl as unknown as typeof fetch,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/wav");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
    expect(fetchImpl.mock.calls[1]?.[0]).toBe("https://fal.media/fala.wav");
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

describe("Sem gateway do Lovable nem chave do Gemini nas ferramentas", () => {
  const files = [
    "../src/lib/ai.functions.ts",
    "../src/lib/video-motion.functions.ts",
    "../src/lib/fal-ai.server.ts",
    "../src/lib/speech/speech-request.server.ts",
    "../src/routes/api/audio.ts",
  ];
  it.each(files)("%s não referencia gateway, Lovable nem Gemini direto", (file) => {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    expect(source).not.toContain("ai.gateway.lovable.dev");
    expect(source).not.toContain("LOVABLE_API_KEY");
    expect(source).not.toContain("@lovable.dev/ai-gateway");
    expect(source).not.toContain("GEMINI_API_KEY");
    expect(source).not.toContain("OPENAI_API_KEY");
    expect(source).not.toContain("generativelanguage");
    expect(source).not.toContain("gemini.server");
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
