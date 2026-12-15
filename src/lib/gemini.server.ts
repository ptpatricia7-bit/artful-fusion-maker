/**
 * Chamadas diretas à API do Gemini com a chave própria do projeto
 * (GEMINI_API_KEY), sem depender dos créditos do workspace do Lovable.
 *
 * Erros do provedor viram mensagens amigáveis em português: o corpo da
 * resposta de erro nunca é repassado à usuária (pode conter detalhes
 * internos) e a chave nunca aparece em mensagens ou logs.
 */

export const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

export const AI_NOT_CONFIGURED_MESSAGE = "A inteligência artificial não está configurada.";

export const VIDEO_SPEECH_UNAVAILABLE_MESSAGE =
  "O vídeo com fala está temporariamente indisponível. Use o Estúdio de vídeo enquanto isso; nenhum crédito foi cobrado por esta tentativa.";

type Env = Record<string, string | undefined>;

const MODEL_PATTERN = /^[a-z0-9][a-z0-9._-]*$/i;

function modelFromEnv(env: Env, name: string, fallback: string): string {
  const value = env[name]?.trim();
  return value && MODEL_PATTERN.test(value) ? value : fallback;
}

export function geminiApiKey(env: Env = process.env): string | null {
  const key = env["GEMINI_API_KEY"]?.trim();
  return key ? key : null;
}

export function geminiTextModel(env: Env = process.env): string {
  return modelFromEnv(env, "GEMINI_TEXT_MODEL", "gemini-2.5-flash");
}

export function geminiImageModel(env: Env = process.env): string {
  return modelFromEnv(env, "GEMINI_IMAGE_MODEL", "gemini-2.5-flash-image");
}

export function geminiTtsModel(env: Env = process.env): string {
  return modelFromEnv(env, "GEMINI_TTS_MODEL", "gemini-2.5-flash-preview-tts");
}

/** Mensagem amigável por status HTTP, sem vazar o corpo do erro. */
export function geminiErrorMessage(status: number): string {
  if (status === 429) return "Muitos pedidos ao mesmo tempo. Aguarde um pouco e tente novamente.";
  if (status === 400 || status === 401 || status === 403) {
    return "A inteligência artificial não está disponível agora. Tente novamente mais tarde.";
  }
  if (status >= 500) return "A inteligência artificial não respondeu agora. Tente novamente.";
  return "Não foi possível concluir com a inteligência artificial agora. Tente novamente.";
}

export type GeminiResult = { ok: true; json: GeminiResponse } | { ok: false; erro: string };

export type GeminiPart = {
  text?: string;
  inlineData?: { mimeType?: string; data?: string };
};

export type GeminiResponse = {
  candidates?: {
    content?: { parts?: GeminiPart[] };
    groundingMetadata?: {
      groundingChunks?: { web?: { uri?: string; title?: string } }[];
    };
  }[];
};

type FetchImpl = typeof fetch;

/**
 * POST /models/<modelo>:generateContent com a chave no header
 * x-goog-api-key. Chave ausente devolve erro amigável sem chamar a rede,
 * para a ferramenta poder checar a configuração antes de reservar créditos.
 */
export async function geminiGenerateContent(options: {
  model: string;
  body: unknown;
  apiKey?: string | null;
  fetchImpl?: FetchImpl;
  timeoutMs?: number;
}): Promise<GeminiResult> {
  const apiKey = options.apiKey === undefined ? geminiApiKey() : options.apiKey;
  if (!apiKey) return { ok: false, erro: AI_NOT_CONFIGURED_MESSAGE };
  const fetchImpl = options.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await fetchImpl(`${GEMINI_API_BASE}/models/${options.model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(options.body),
      signal: AbortSignal.timeout(options.timeoutMs ?? 120_000),
    });
  } catch {
    return { ok: false, erro: "A inteligência artificial não respondeu agora. Tente novamente." };
  }
  if (!res.ok) {
    // Consome o corpo sem repassá-lo: ele pode conter detalhes internos.
    await res.text().catch(() => "");
    return { ok: false, erro: geminiErrorMessage(res.status) };
  }
  const json = (await res.json().catch(() => null)) as GeminiResponse | null;
  if (!json)
    return { ok: false, erro: "A inteligência artificial devolveu uma resposta inválida." };
  return { ok: true, json };
}

export function geminiResponseText(json: GeminiResponse): string {
  const parts = json.candidates?.[0]?.content?.parts ?? [];
  return parts
    .map((part) => part.text ?? "")
    .join("")
    .trim();
}

/** URLs das fontes da busca (grounding), sem duplicar. */
export function geminiGroundingSources(json: GeminiResponse): string[] {
  const chunks = json.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const urls: string[] = [];
  for (const chunk of chunks) {
    const uri = chunk.web?.uri?.trim();
    if (uri && !urls.includes(uri)) urls.push(uri);
  }
  return urls;
}

export function geminiResponseImage(
  json: GeminiResponse,
): { mimeType: string; data: string } | null {
  const parts = json.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    if (part.inlineData?.data) {
      return { mimeType: part.inlineData.mimeType || "image/png", data: part.inlineData.data };
    }
  }
  return null;
}

/** Separa uma data URL de imagem em mimeType + base64 para inlineData. */
export function parseImageDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=]+)$/i.exec(dataUrl.trim());
  if (!match) return null;
  return { mimeType: match[1]!.toLowerCase(), data: match[2]! };
}
