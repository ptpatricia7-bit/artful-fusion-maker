export type MotionInput = {
  pedido: string;
  roteiro: string;
  personagem: string;
  duracao: "5s" | "6s" | "8s" | "10s" | "15s";
  formato: "9:16" | "16:9";
  resolucao: "720p" | "1080p";
  imagem?: string;
};

export function speechWordLimit(duration: string) {
  return Math.floor(Math.max(0, Number.parseInt(duration, 10) - 1) * 2);
}

export function countSpeechWords(script: string) {
  return script.trim().split(/\s+/).filter(Boolean).length;
}

export function motionFailureStatus(outcome: string | undefined) {
  return outcome === "not_started" || outcome === "failed" ? "failed" as const : "unknown" as const;
}

export function validateMotion(data: unknown): MotionInput {
  if (!data || typeof data !== "object") throw new Error("Preencha a cena do vídeo.");
  const d = data as Record<string, unknown>;
  if (typeof d['pedido'] !== "string" || d['pedido'].trim().length < 10 || d['pedido'].length > 3000) throw new Error("Descreva a cena com 10 a 3.000 caracteres.");
  const duration = d['duracao'];
  if (duration !== "5s" && duration !== "6s" && duration !== "8s" && duration !== "10s" && duration !== "15s") throw new Error("Escolha uma duração de até 15 segundos.");
  const script = typeof d['roteiro'] === "string" ? d['roteiro'].trim() : "";
  const limit = speechWordLimit(duration);
  if (countSpeechWords(script) > limit) throw new Error(`Este trecho tem fala demais para ${duration}. Use até ${limit} palavras ou divida o roteiro em trechos. Nada foi enviado à IA.`);
  const image = d['imagem'];
  if (image !== undefined && (typeof image !== "string" || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(image) || image.length > 8_400_000)) throw new Error("Use uma foto PNG, JPG ou WebP de até 6 MB.");
  return {
    pedido: d['pedido'].trim(), roteiro: script,
    personagem: typeof d['personagem'] === "string" ? d['personagem'].trim().slice(0, 800) : "",
    duracao: duration, formato: d['formato'] === "16:9" ? "16:9" : "9:16",
    resolucao: d['resolucao'] === "1080p" ? "1080p" : "720p",
    ...(typeof image === "string" ? { imagem: image } : {}),
  };
}

export function motionPrompt(data: MotionInput) {
  return `Create a continuous photorealistic video, not a still image, slideshow or animated poster. Natural body movement, subtle hand gestures, blinking, realistic skin, sharp face, smooth camera movement. No distorted face, extra limbs, exaggerated expressions, captions, text overlays or invented logos. Preserve the identity, clothing and product from the supplied photo when present. Do not stretch the photo. Keep the speaking mouth clearly visible and unobstructed.
Scene: ${data.pedido}
Character and voice: ${data.personagem || "Follow the adult character described in the scene or shown in the photo. Warm, natural Brazilian Portuguese voice, consistent throughout."}
${data.roteiro ? `The character speaks the following line in Brazilian Portuguese, with natural synchronized lip movements and audible native speech. Generate the picture and speech together. Say only the supplied line without inventing, skipping or adding words. No background music overpowering the voice. The speaker says: ${data.roteiro}` : "No dialogue. Only subtle ambient sound matching the scene."}`;
}

export function parseMotionJob(value: unknown) {
  if (!value || typeof value !== "object") throw new Error("Não foi possível consultar o vídeo.");
  const d = value as Record<string, unknown>;
  const status = d['status'];
  if (status !== "queued" && status !== "in_progress" && status !== "completed" && status !== "failed") throw new Error("Não foi possível consultar o andamento do vídeo.");
  return { status, progress: typeof d['progress'] === "number" ? Math.max(0, Math.min(100, d['progress'])) : 0 };
}