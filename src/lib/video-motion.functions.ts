import { createServerFn } from "@tanstack/react-start";
import { generateVideo, getVideo, downloadVideo, GatewayError } from "@lovable.dev/ai-gateway";
import { requireAuthenticatedUser } from "@/lib/authenticated-server.middleware";
import { pausedAiMessage, gatewayError } from "@/lib/ai-control.server";
import { validateMotion, motionPrompt, parseMotionJob, motionFailureStatus } from "@/lib/video-motion";
import { reserveAiCredits } from "@/lib/access.server";
import { videoCreditCost } from "@/lib/ai-credits";

async function safeError(error: unknown) {
  if (error instanceof GatewayError) {
    const status = error.httpStatus ?? 500;
    const message = status === 402 ? "Os créditos de inteligência artificial acabaram. Adicione créditos para continuar."
      : status === 403 ? "A geração de vídeo está indisponível para esta conta."
      : status === 429 ? "Já existem vídeos sendo gerados. Aguarde e consulte o andamento."
      : "Não foi possível concluir o pedido de vídeo. Ele pode já ter sido iniciado; consulte o andamento antes de tentar de novo.";
    // Reuse the persistent credit/provider-denial pause without exposing provider internals.
    return gatewayError(Response.json({ message, type: String(error.remote?.code ?? "") }, { status }));
  }
  return "Não foi possível concluir agora. Seu roteiro foi mantido; consulte o andamento antes de tentar novamente.";
}

export const createMotionVideo = createServerFn({ method: "POST" })
  .middleware([requireAuthenticatedUser])
  .inputValidator(validateMotion)
  .handler(async ({ data, context }) => {
    const paused = await pausedAiMessage();
    if (paused) return { id: null, erro: "A geração de vídeos está pausada por falta de créditos ou indisponibilidade da IA. Seu roteiro foi mantido." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: active } = await context.supabase.from("video_motion_jobs").select("id,provider_id").in("status", ["submitting", "queued", "in_progress", "unknown"]).limit(1).maybeSingle();
    if (active) return active.provider_id ? { id: active.id, erro: null } : { id: null, erro: "Um pedido anterior ainda precisa ser verificado. Não iniciaremos outro vídeo para evitar cobrança duplicada." };
    const { data: row, error: reserveError } = await supabaseAdmin.from("video_motion_jobs").insert({ user_id: context.userId }).select("id").single();
    if (reserveError || !row) return { id: null, erro: "Já existe um pedido em andamento ou não foi possível reservá-lo. Consulte o andamento antes de tentar novamente." };
    const reservation = await reserveAiCredits(
      context.userId,
      videoCreditCost(data.duracao, data.resolucao),
    );
    if (!reservation.ok) {
      await supabaseAdmin.from("video_motion_jobs").update({ status: "failed" }).eq("id", row.id).eq("user_id", context.userId);
      return { id: null, erro: reservation.erro };
    }
    try {
      const input: ({ type: "text"; text: string } | { type: "image"; data: string; mime_type: string })[] = [{ type: "text", text: motionPrompt(data) }];
      if (data.imagem) {
        const [header, base64] = data.imagem.split(",");
        if (!base64) throw new Error("Foto inválida.");
        input.push({ type: "image", data: base64, mime_type: header?.slice(5).split(";")[0] ?? "image/jpeg" });
      }
      const job = await generateVideo({ model: "google/gemini-omni-1.2-flash", input, response_format: { type: "video", duration: data.duracao, resolution: data.resolucao, aspect_ratio: data.formato } });
      const { error } = await supabaseAdmin.from("video_motion_jobs").update({ provider_id: job.id, status: job.status }).eq("id", row.id).eq("user_id", context.userId);
      if (error) return { id: row.id, erro: "O vídeo foi iniciado, mas o andamento não foi salvo. Não gere outro agora." };
      return { id: row.id, erro: null };
    } catch (error) {
      const status = motionFailureStatus(error instanceof GatewayError ? error.outcome : undefined);
      const recoveryId = error instanceof GatewayError ? error.ids?.jobId : undefined;
      await supabaseAdmin.from("video_motion_jobs").update({ status, ...(recoveryId ? { provider_id: recoveryId } : {}) }).eq("id", row.id).eq("user_id", context.userId);
      return { id: status === "unknown" ? row.id : null, erro: await safeError(error) };
    }
  });

export const checkMotionVideo = createServerFn({ method: "POST" })
  .middleware([requireAuthenticatedUser])
  .inputValidator((value: unknown) => {
    if (!value || typeof value !== "object" || !("id" in value) || typeof value.id !== "string" || !/^[0-9a-f-]{36}$/i.test(value.id)) throw new Error("Pedido de vídeo inválido.");
    return { id: value.id };
  })
  .handler(async ({ data, context }) => {
    const empty = { pronto: false, progresso: 0, video: null as string | null, erro: null as string | null };
    const { data: row, error } = await context.supabase.from("video_motion_jobs").select("provider_id,storage_path,status").eq("id", data.id).eq("user_id", context.userId).maybeSingle();
    if (error || !row) return { ...empty, erro: "Este vídeo não foi encontrado na sua conta." };
    if (!row.provider_id) return { ...empty, erro: "O pedido ainda não pôde ser confirmado. Não inicie outro vídeo agora." };
    try {
      if (row.storage_path) {
        const { data: signed, error: signingError } = await context.supabase.storage.from("motion-videos").createSignedUrl(row.storage_path, 3600);
        if (signingError || !signed) return { ...empty, erro: "Não foi possível abrir o vídeo salvo. Consulte novamente." };
        return { pronto: true, progresso: 100, video: signed.signedUrl, erro: null };
      }
      const job = parseMotionJob(await getVideo(row.provider_id));
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("video_motion_jobs").update({ status: job.status }).eq("id", data.id).eq("user_id", context.userId);
      if (job.status === "failed") return { ...empty, erro: "A IA não conseguiu criar este vídeo. Revise a foto e use uma fala mais curta antes de tentar novamente." };
      if (job.status !== "completed") return { ...empty, progresso: job.progress };
      const blob = await (await downloadVideo(row.provider_id)).blob();
      const path = `${context.userId}/${data.id}.mp4`;
      const { error: uploadError } = await supabaseAdmin.storage.from("motion-videos").upload(path, blob, { contentType: "video/mp4", upsert: true });
      if (uploadError) return { ...empty, erro: "O vídeo ficou pronto, mas não foi possível salvá-lo. Consulte novamente, sem gerar outro." };
      await supabaseAdmin.from("video_motion_jobs").update({ storage_path: path }).eq("id", data.id).eq("user_id", context.userId);
      const { data: signed } = await context.supabase.storage.from("motion-videos").createSignedUrl(path, 3600);
      return signed ? { pronto: true, progresso: 100, video: signed.signedUrl, erro: null } : { ...empty, erro: "Vídeo salvo. Consulte novamente para abrir." };
    } catch (error) { return { ...empty, erro: await safeError(error) }; }
  });