// Materiais prontos da Comunidade Auriluna — vídeos e ganchos para as
// membros pegarem e postarem. Sem promessa de ganho.

export type CommunityMaterial = {
  id: string;
  title: string;
  product: string;
  hook: string;
  video_path: string | null;
  video_url: string | null;
  created_at: string;
};

export const MATERIALS_BUCKET = "community-materials";
export const B4YOU_INVITE_KEY = "b4you_invite_url";
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
export const VIDEO_MIME_TYPES = ["video/mp4", "video/quicktime", "video/webm"] as const;

export function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value.trim()).protocol === "https:";
  } catch {
    return false;
  }
}

export type MaterialInput = {
  title: string;
  product: string;
  hook: string;
  videoUrl: string;
  hasVideoFile: boolean;
  hasExistingVideo: boolean;
};

export function validateMaterial(input: MaterialInput): {
  title: string;
  product: string;
  hook: string;
  videoUrl: string | null;
} {
  const title = input.title.trim();
  const product = input.product.trim();
  const hook = input.hook.trim();
  const videoUrl = input.videoUrl.trim();
  if (!title) throw new Error("Dê um título para o material.");
  if (title.length > 140) throw new Error("Título muito longo (máximo 140 caracteres).");
  if (product.length > 140) throw new Error("Nome do produto muito longo (máximo 140 caracteres).");
  if (!hook) throw new Error("Cole o texto do gancho.");
  if (hook.length > 2000) throw new Error("Gancho muito longo (máximo 2000 caracteres).");
  if (videoUrl && !isHttpsUrl(videoUrl))
    throw new Error("O link do vídeo precisa começar com https://");
  if (!input.hasVideoFile && !videoUrl && !input.hasExistingVideo)
    throw new Error("Escolha o arquivo do vídeo ou cole o link do vídeo.");
  return { title, product, hook, videoUrl: videoUrl || null };
}

export function validateVideoFile(file: { size: number; type: string }): void {
  if (!(VIDEO_MIME_TYPES as readonly string[]).includes(file.type))
    throw new Error("O vídeo precisa ser MP4, MOV ou WebM.");
  if (file.size > MAX_VIDEO_BYTES) throw new Error("Vídeo muito grande (máximo 200 MB).");
}

export function materialFileName(originalName: string, unique: string): string {
  const ext =
    originalName
      .split(".")
      .pop()
      ?.toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "mp4";
  return `${unique}.${ext}`;
}
