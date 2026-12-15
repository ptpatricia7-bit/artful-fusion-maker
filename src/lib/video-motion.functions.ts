import { createServerFn } from "@tanstack/react-start";
import { requireAuthenticatedUser } from "@/lib/authenticated-server.middleware";
import { validateMotion } from "@/lib/video-motion";
import { VIDEO_SPEECH_UNAVAILABLE_MESSAGE } from "@/lib/fal-ai.server";

/**
 * O vídeo com fala dependia do gateway do Lovable, cujos créditos do
 * workspace acabaram. Sem um provedor direto equivalente ligado, a
 * ferramenta fica temporariamente indisponível: avisa antes de reservar
 * créditos ou criar pedido, para não cobrar por algo que não vai gerar.
 * O Estúdio de vídeo (fal.ai) continua funcionando.
 */
export const createMotionVideo = createServerFn({ method: "POST" })
  .middleware([requireAuthenticatedUser])
  .inputValidator(validateMotion)
  .handler(async () => {
    return { id: null, erro: VIDEO_SPEECH_UNAVAILABLE_MESSAGE };
  });

export const checkMotionVideo = createServerFn({ method: "POST" })
  .middleware([requireAuthenticatedUser])
  .inputValidator((value: unknown) => {
    if (
      !value ||
      typeof value !== "object" ||
      !("id" in value) ||
      typeof value.id !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(value.id)
    )
      throw new Error("Pedido de vídeo inválido.");
    return { id: value.id };
  })
  .handler(async ({ data, context }) => {
    const empty = {
      pronto: false,
      progresso: 0,
      video: null as string | null,
      erro: null as string | null,
    };
    const { data: row, error } = await context.supabase
      .from("video_motion_jobs")
      .select("provider_id,storage_path,status")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error || !row) return { ...empty, erro: "Este vídeo não foi encontrado na sua conta." };
    // Vídeo já salvo continua abrindo normalmente.
    if (row.storage_path) {
      const { data: signed, error: signingError } = await context.supabase.storage
        .from("motion-videos")
        .createSignedUrl(row.storage_path, 3600);
      if (signingError || !signed)
        return { ...empty, erro: "Não foi possível abrir o vídeo salvo. Consulte novamente." };
      return { pronto: true, progresso: 100, video: signed.signedUrl, erro: null };
    }
    // Pedidos antigos dependiam do gateway do Lovable e não podem mais
    // ser consultados; não cobramos nada novo por esta consulta.
    return { ...empty, erro: VIDEO_SPEECH_UNAVAILABLE_MESSAGE };
  });
