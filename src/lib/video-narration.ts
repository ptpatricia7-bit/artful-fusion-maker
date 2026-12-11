export function narrationDuration(videoSeconds: number, audioSeconds: number) {
  if (!Number.isFinite(videoSeconds) || videoSeconds <= 0 || !Number.isFinite(audioSeconds) || audioSeconds <= 0) {
    throw new Error("Não foi possível ler a duração do vídeo ou da narração.");
  }
  return Math.max(videoSeconds, audioSeconds);
}

/** Browser-only composition; the final frame remains visible until narration ends. */
export async function composeNarration(videoUrl: string, audioBlob: Blob): Promise<Blob> {
  if (typeof MediaRecorder === "undefined") throw new Error("Este navegador não permite juntar áudio e vídeo. Use Chrome ou Edge atualizado.");
  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.playsInline = true;
  const loaded = new Promise<void>((resolve, reject) => {
    video.onloadeddata = () => resolve();
    video.onerror = () => reject(new Error("Não foi possível abrir o vídeo para adicionar a narração."));
  });
  video.src = videoUrl;
  await loaded;
  const audio = new AudioContext();
  let stream: MediaStream | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let recorder: MediaRecorder | undefined;
  try {
    const buffer = await audio.decodeAudioData(await audioBlob.arrayBuffer());
    const duration = narrationDuration(video.duration, buffer.duration);
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Não foi possível preparar o vídeo.");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    stream = canvas.captureStream(30);
    const output = audio.createMediaStreamDestination();
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(output);
    output.stream.getAudioTracks().forEach(track => stream?.addTrack(track));
    const mime = ["video/mp4", "video/webm;codecs=vp8,opus", "video/webm"].find(type => MediaRecorder.isTypeSupported(type));
    if (!mime) throw new Error("Este navegador não consegue exportar o vídeo narrado.");
    recorder = new MediaRecorder(stream, { mimeType: mime });
    const chunks: Blob[] = [];
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    const finished = new Promise<Blob>((resolve, reject) => {
      if (!recorder) return reject(new Error("Não foi possível preparar a gravação."));
      recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
      recorder.onerror = () => reject(new Error("Não foi possível exportar o vídeo narrado."));
    });
    await audio.resume();
    await video.play();
    recorder.start(250);
    const start = audio.currentTime;
    source.start();
    timer = setInterval(() => {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      if (audio.currentTime - start >= duration && recorder?.state === "recording") recorder.stop();
    }, 33);
    return await finished;
  } finally {
    if (timer) clearInterval(timer);
    if (recorder?.state === "recording") recorder.stop();
    video.pause();
    video.removeAttribute("src");
    video.load();
    stream?.getTracks().forEach(track => track.stop());
    await audio.close();
  }
}