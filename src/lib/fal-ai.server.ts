/**
 * Chamadas diretas à fal.ai com a chave própria do projeto (FAL_KEY),
 * sem depender dos créditos do workspace do Lovable. É a única chave
 * própria de IA configurada nos segredos do projeto.
 *
 * Erros do provedor viram mensagens amigáveis em português: o corpo da
 * resposta de erro nunca é repassado à usuária (pode conter detalhes
 * internos) e a chave nunca aparece em mensagens ou logs.
 */

export const FAL_RUN_BASE = "https://fal.run";

export const FAL_TEXT_ENDPOINT = `${FAL_RUN_BASE}/openrouter/router`;
export const FAL_IMAGE_EDIT_ENDPOINT = `${FAL_RUN_BASE}/fal-ai/nano-banana/edit`;
export const FAL_IMAGE_ENDPOINT = `${FAL_RUN_BASE}/fal-ai/nano-banana`;
export const FAL_SPEECH_ENDPOINT = `${FAL_RUN_BASE}/fal-ai/kokoro/brazilian-portuguese`;

export const AI_NOT_CONFIGURED_MESSAGE = "A inteligência artificial não está configurada.";

export const VIDEO_SPEECH_UNAVAILABLE_MESSAGE =
  "O vídeo com fala está temporariamente indisponível. Use o Estúdio de vídeo enquanto isso; nenhum crédito foi cobrado por esta tentativa.";

type Env = Record<string, string | undefined>;

// Modelo do roteador no formato "provedor/modelo"; sem ".." nem espaços.
const TEXT_MODEL_PATTERN = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*)*$/i;

export function falApiKey(env: Env = process.env): string | null {
  const key = env["FAL_KEY"]?.trim();
  return key ? key : null;
}

export function falTextModel(env: Env = process.env): string {
  const value = env["FAL_TEXT_MODEL"]?.trim();
  return value && TEXT_MODEL_PATTERN.test(value) ? value : "google/gemini-3.8-flash";
}

/** Mensagem amigável por status HTTP, sem vazar o corpo do erro. */
export function falErrorMessage(status: number): string {
  if (status === 429) return "Muitos pedidos ao mesmo tempo. Aguarde um pouco e tente novamente.";
  if (status === 400 || status === 401 || status === 403) {
    return "A inteligência artificial não está disponível agora. Tente novamente mais tarde.";
  }
  if (status >= 500) return "A inteligência artificial não respondeu agora. Tente novamente.";
  return `Não foi possível concluir com a inteligência artificial agora. Tente novamente. (código ${status})`;
}

export type FalResult<T> = { ok: true; json: T } | { ok: false; erro: string; status?: number };

type FetchImpl = typeof fetch;

type FalCallOptions = {
  apiKey?: string | null;
  fetchImpl?: FetchImpl;
  timeoutMs?: number;
};

/**
 * POST num endpoint fal.run com Authorization: Key <FAL_KEY>.
 * Chave ausente devolve erro amigável sem chamar a rede, para a
 * ferramenta poder checar a configuração antes de reservar créditos.
 */
export async function falPost<T>(
  endpoint: string,
  body: unknown,
  options: FalCallOptions = {},
): Promise<FalResult<T>> {
  const apiKey = options.apiKey === undefined ? falApiKey() : options.apiKey;
  if (!apiKey) return { ok: false, erro: AI_NOT_CONFIGURED_MESSAGE };
  const fetchImpl = options.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await fetchImpl(endpoint, {
      method: "POST",
      headers: { Authorization: `Key ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(options.timeoutMs ?? 120_000),
    });
  } catch {
    return { ok: false, erro: "A inteligência artificial não respondeu agora. Tente novamente." };
  }
  if (!res.ok) {
    // Diagnóstico temporário: mostra só o detalhe de validação do provedor
    // (sem chave nem corpo completo) para corrigir a integração.
    const raw = await res.text().catch(() => "");
    let detail = "";
    try {
      const parsed = JSON.parse(raw) as { detail?: unknown; message?: unknown; error?: unknown };
      const value = parsed.detail ?? parsed.message ?? parsed.error;
      detail = typeof value === "string" ? value : JSON.stringify(value ?? "");
    } catch {
      detail = raw;
    }
    detail = detail.replace(/\s+/g, " ").slice(0, 220);
    console.error("fal.ai error", res.status, detail);
    return { ok: false, erro: falErrorMessage(res.status), status: res.status };
  }
  const json = (await res.json().catch(() => null)) as T | null;
  if (!json)
    return { ok: false, erro: "A inteligência artificial devolveu uma resposta inválida." };
  return { ok: true, json };
}

export type FalTextResponse = { output?: string; usage?: unknown };

/** Texto (roteiros, análises) e pesquisa de mercado com busca na web. */
export async function falText(
  input: {
    prompt: string;
    systemPrompt?: string;
    model?: string;
    maxTokens?: number;
    enableWebSearch?: boolean;
  },
  options: FalCallOptions = {},
): Promise<{ ok: true; texto: string } | { ok: false; erro: string; status?: number }> {
  const result = await falPost<FalTextResponse>(
    FAL_TEXT_ENDPOINT,
    {
      prompt: input.prompt,
      ...(input.systemPrompt ? { system_prompt: input.systemPrompt } : {}),
      model: input.model ?? falTextModel(),
      // O endpoint exige reasoning ligado; sem isso ele devolve 422.
      reasoning: true,
      ...(input.maxTokens ? { max_tokens: input.maxTokens } : {}),
      ...(input.enableWebSearch ? { enable_web_search: true } : {}),
    },
    options,
  );
  if (!result.ok) return result;
  const texto = typeof result.json.output === "string" ? result.json.output.trim() : "";
  if (!texto) return { ok: false, erro: "A inteligência artificial devolveu uma resposta vazia." };
  return { ok: true, texto };
}

export type FalImageResponse = {
  images?: { url?: string }[];
  description?: string;
};

function firstImageUrl(json: FalImageResponse): string | null {
  const url = json.images?.[0]?.url?.trim();
  return url && /^https:\/\//i.test(url) ? url : null;
}

/** Edição de imagem do Estúdio: 1-2 imagens de entrada (data URIs ou URLs). */
export async function falImageEdit(
  input: { prompt: string; imageUrls: string[] },
  options: FalCallOptions = {},
): Promise<{ ok: true; imagem: string } | { ok: false; erro: string; status?: number }> {
  const result = await falPost<FalImageResponse>(
    FAL_IMAGE_EDIT_ENDPOINT,
    { prompt: input.prompt, image_urls: input.imageUrls, num_images: 1 },
    { timeoutMs: 180_000, ...options },
  );
  if (!result.ok) return result;
  const imagem = firstImageUrl(result.json);
  if (!imagem) return { ok: false, erro: "Não foi possível criar a imagem agora." };
  return { ok: true, imagem };
}

/** Imagem de criativo a partir só do texto. */
export async function falImageCreate(
  input: { prompt: string },
  options: FalCallOptions = {},
): Promise<{ ok: true; imagem: string } | { ok: false; erro: string; status?: number }> {
  const result = await falPost<FalImageResponse>(
    FAL_IMAGE_ENDPOINT,
    { prompt: input.prompt, num_images: 1 },
    { timeoutMs: 180_000, ...options },
  );
  if (!result.ok) return result;
  const imagem = firstImageUrl(result.json);
  if (!imagem) return { ok: false, erro: "Não foi possível criar a imagem agora." };
  return { ok: true, imagem };
}

export type FalSpeechResponse = { audio?: { url?: string } };

export type KokoroVoice = "pf_dora" | "pm_alex" | "pm_santa";

/** Vozes atuais da tela (Kore/Puck) mapeadas para o Kokoro em português. */
export function kokoroVoice(voice: string | undefined): KokoroVoice {
  if (voice === "Puck" || voice === "pm_alex") return "pm_alex";
  if (voice === "pm_santa") return "pm_santa";
  return "pf_dora";
}

/** Fala em português brasileiro; devolve a URL do áudio gerado. */
export async function falSpeech(
  input: { texto: string; voz?: string },
  options: FalCallOptions = {},
): Promise<{ ok: true; audioUrl: string } | { ok: false; erro: string; status?: number }> {
  const result = await falPost<FalSpeechResponse>(
    FAL_SPEECH_ENDPOINT,
    { prompt: input.texto, voice: kokoroVoice(input.voz) },
    options,
  );
  if (!result.ok) return result;
  const audioUrl = result.json.audio?.url?.trim();
  if (!audioUrl || !/^https:\/\//i.test(audioUrl)) {
    return { ok: false, erro: "Não foi possível gerar o áudio agora. Tente novamente." };
  }
  return { ok: true, audioUrl };
}

/** Confere se a string é uma data URL de imagem em base64 bem-formada. */
export function isImageDataUrl(value: string): boolean {
  return /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i.test(value.trim());
}
