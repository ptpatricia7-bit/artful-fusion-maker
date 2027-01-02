import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { AppNav } from "@/components/AppNav";
import { gerarTexto } from "@/lib/ai.functions";
import { createMotionVideo, checkMotionVideo } from "@/lib/video-motion.functions";
import { countSpeechWords, speechWordLimit } from "@/lib/video-motion";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Download, RefreshCw, Sparkles, Video, Volume2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { baixarBlob } from "@/lib/video-composer";
import { produtos } from "@/lib/tarte-data";
import { ShareCreation } from "@/components/ShareCreation";
import { VideoNarration } from "@/components/VideoNarration";

export const Route = createFileRoute("/_authenticated/video")({
  head: () => ({
    meta: [
      { title: "Gerador de vídeo com IA — Auriluna" },
      {
        name: "description",
        content:
          "Crie vídeos animados com fala em português, foto de referência e roteiro separado na Auriluna.",
      },
      { property: "og:title", content: "Gerador de vídeo com IA — Auriluna" },
      {
        property: "og:description",
        content: "Gere movimento e fala juntos e compartilhe seus vídeos pelo WhatsApp.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: GeradorVideo,
});

const duracoes = ["5s", "6s", "8s", "10s", "15s"];

function GeradorVideo() {
  const criar = useServerFn(createMotionVideo);
  const consultar = useServerFn(checkMotionVideo);
  const escrever = useServerFn(gerarTexto);

  const [pedido, setPedido] = useState("");
  const [duracao, setDuracao] = useState("15s");
  const [modo, setModo] = useState<"fala" | "cena">("fala");
  const [roteiro, setRoteiro] = useState("");
  const [personagem, setPersonagem] = useState("");
  const [resolucao, setResolucao] = useState("720p");
  const [pedidoId, setPedidoId] = useState<string | null>(null);
  const [formato, setFormato] = useState("9:16");
  const [imagem, setImagem] = useState<string | null>(null);
  const [video, setVideo] = useState<string | null>(null);
  const [estado, setEstado] = useState<"parado" | "criando" | "escrevendo">("parado");
  const [progresso, setProgresso] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const cancelado = useRef(false);
  const palavras = countSpeechWords(roteiro);
  const limite = speechWordLimit(duracao);
  const ocupado = estado !== "parado";
  useEffect(() => () => { cancelado.current = true; }, []);

  const carregarFoto = (arquivo: File | undefined) => {
    if (!arquivo) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(arquivo.type) || arquivo.size > 6 * 1024 * 1024) {
      setErro("Use uma foto JPG, PNG ou WebP de até 6 MB."); return;
    }
    setErro(null);
    const leitor = new FileReader();
    leitor.onload = () => setImagem(String(leitor.result));
    leitor.onerror = () => setErro("Não foi possível abrir esta foto.");
    leitor.readAsDataURL(arquivo);
  };

  const sugerirCena = async () => {
    setEstado("escrevendo");
    setErro(null);
    try {
      const produto = produtos[Math.floor(Math.random() * produtos.length)];
      if (!produto) throw new Error("Descreva o produto para sugerir uma cena.");
      const r = await escrever({
        data: {
          sistema:
            "Você escreve descrições de cena para geradores de vídeo por IA. Responda apenas com um parágrafo único em português do Brasil, descrevendo cena, câmera, luz, clima e o som desejado. Sem títulos, sem listas.",
          pedido: `Descreva uma cena de vídeo vertical de até 8 segundos para vender o produto "${produto.nome}" no TikTok Shop. Um único plano contínuo, sem cortes, com som ambiente descrito.`,
        },
      });
      if (r.erro) { setErro(r.erro); return; }
      setPedido(r.texto);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível sugerir a cena.");
    } finally {
      setEstado("parado");
    }
  };

  const acompanhar = async (id: string) => {
    for (let tentativa = 0; tentativa < 90; tentativa++) {
      if (cancelado.current) return;
      const r = await consultar({ data: { id } });
      if (cancelado.current) return;
      if (r.erro) { setErro(r.erro); return; }
      setProgresso(r.progresso);
      if (r.pronto && r.video) { setVideo(r.video); return; }
      await new Promise(resolve => setTimeout(resolve, 7000));
    }
    setErro("Seu vídeo ainda está em andamento. Use Consultar vídeo; não precisa gerar outro.");
  };

  const gerar = async () => {
    if (modo === "fala" && (!roteiro.trim() || palavras > limite)) {
      setErro(`Use uma fala de até ${limite} palavras para ${duracao}. Divida roteiros maiores em trechos.`); return;
    }
    setEstado("criando");
    setErro(null);
    setVideo(null);
    setProgresso(0);
    cancelado.current = false;
    try {
      const result = await criar({
        data: { pedido, roteiro: modo === "fala" ? roteiro : "", personagem, duracao, formato, resolucao, ...(imagem ? { imagem } : {}) },
      });
      if (result.id) setPedidoId(result.id);
      if (result.erro || !result.id) { setErro(result.erro || "Não foi possível iniciar o vídeo."); return; }
      await acompanhar(result.id);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível criar o vídeo agora.");
    } finally {
      setEstado("parado");
    }
  };

  const retomar = async () => {
    setEstado("criando"); setErro(null); cancelado.current = false;
    try {
      let id = pedidoId;
      if (!id) {
        const { data, error } = await supabase.from("video_motion_jobs").select("id").order("created_at", { ascending: false }).limit(1).maybeSingle();
        if (error || !data) { setErro("Nenhum pedido de vídeo foi encontrado na sua conta."); return; }
        id = data.id; setPedidoId(id);
      }
      await acompanhar(id);
    } catch { setErro("Não foi possível consultar agora. Seu pedido foi mantido."); }
    finally { setEstado("parado"); }
  };

  const baixar = async () => {
    if (!video) return;
    try { const res = await fetch(video); if (!res.ok) throw new Error(); baixarBlob(await res.blob(), "tarte-video.mp4"); }
    catch { setErro("Não foi possível baixar agora. Consulte o vídeo novamente para atualizar o acesso."); }
  };

  const criando = estado === "criando";

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <AppNav />
      <div className="mx-auto max-w-6xl px-5 py-10">
        <h1 className="font-display text-3xl font-bold">Gerador de vídeo com IA</h1>
        <p className="mt-2 text-[13.5px] text-muted-foreground">
          Vídeos com movimento e fala em português.
        </p>

        <div className="mt-6 grid gap-4 lg:grid-cols-[380px_1fr]">
          <div className="glass min-w-0 rounded-2xl p-5">
            <div className="mb-5 grid grid-cols-2 gap-2" role="group" aria-label="Tipo de vídeo">
              <Button variant={modo === "fala" ? "default" : "outline"} disabled={ocupado} aria-pressed={modo === "fala"} onClick={() => setModo("fala")}><Volume2 />Com fala</Button>
              <Button variant={modo === "cena" ? "default" : "outline"} disabled={ocupado} aria-pressed={modo === "cena"} onClick={() => setModo("cena")}><Video />Só cena</Button>
            </div>
            <label htmlFor="motion-scene" className="text-xs text-muted-foreground">Cena e movimento</label>
            <textarea
              id="motion-scene"
              value={pedido}
              disabled={ocupado}
              maxLength={3000}
              onChange={(e) => setPedido(e.target.value)}
              rows={4}
              placeholder="Ex.: apresentadora olhando para a câmera, gesticulando suavemente, rosto nítido e luz natural."
              className="mt-1.5 w-full rounded-xl border border-input bg-secondary/40 px-3 py-2 text-sm outline-none focus:border-primary"
            />
            <Button variant="ghost" size="sm"
              onClick={sugerirCena}
              disabled={estado !== "parado"}
              className="mt-2 text-[13px] font-semibold text-primary disabled:opacity-60"
            >
              {estado === "escrevendo" ? "Escrevendo…" : "Sugerir cena com IA"}
            </Button>

            {modo === "fala" && <>
              <label htmlFor="motion-script" className="mt-4 block text-xs text-muted-foreground">Fala do personagem</label>
              <textarea id="motion-script" value={roteiro} disabled={ocupado} onChange={e => setRoteiro(e.target.value)} maxLength={3000} rows={4} placeholder="Digite o trecho que a pessoa deve falar em português." className="mt-1.5 w-full rounded-xl border border-input bg-secondary/40 px-3 py-2 text-sm outline-none focus:border-primary" />
              <p className={`mt-2 text-xs ${palavras > limite ? "text-destructive" : "text-muted-foreground"}`}>{palavras}/{limite} palavras para {duracao}. Roteiros maiores precisam ser divididos em trechos.</p>
              <label htmlFor="motion-character" className="mt-4 block text-xs text-muted-foreground">Quem fala e tom da voz</label>
              <input id="motion-character" value={personagem} disabled={ocupado} maxLength={800} onChange={e => setPersonagem(e.target.value)} placeholder="Ex.: a mulher em primeiro plano, voz calma e confiante." className="mt-1.5 w-full rounded-xl border border-input bg-secondary/40 px-3 py-2 text-sm outline-none focus:border-primary" />
            </>}

            <label htmlFor="motion-duration" className="mt-4 block text-xs text-muted-foreground">Duração</label>
            <select
              id="motion-duration"
              disabled={ocupado}
              value={duracao}
              onChange={(e) => setDuracao(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-input bg-secondary/40 px-3 py-2 text-sm outline-none focus:border-primary"
            >
              {duracoes.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>

            <label htmlFor="motion-format" className="mt-4 block text-xs text-muted-foreground">Formato</label>
            <select
              id="motion-format"
              value={formato}
              onChange={(e) => setFormato(e.target.value)}
              disabled={ocupado}
              className="mt-1.5 w-full rounded-xl border border-input bg-secondary/40 px-3 py-2 text-sm outline-none focus:border-primary disabled:opacity-60"
            >
              <option value="9:16">Vertical (TikTok)</option>
              <option value="16:9">Horizontal</option>
            </select>

            <label htmlFor="motion-quality" className="mt-4 block text-xs text-muted-foreground">Qualidade</label>
            <select id="motion-quality" value={resolucao} disabled={ocupado} onChange={e => setResolucao(e.target.value)} className="mt-1.5 w-full rounded-xl border border-input bg-secondary/40 px-3 py-2 text-sm outline-none focus:border-primary"><option value="720p">720p</option><option value="1080p">1080p · maior definição</option></select>

            <label htmlFor="motion-photo" className="mt-4 block text-xs text-muted-foreground">
              Foto de partida (opcional)
            </label>
            <input
              id="motion-photo"
              disabled={ocupado}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => carregarFoto(e.target.files?.[0])}
              className="mt-1.5 w-full text-[13px] text-muted-foreground"
            />
            {imagem && (
              <div className="mt-3 flex items-center gap-3">
                <img src={imagem} alt="Foto de partida" className="h-16 w-16 rounded-lg object-cover" />
                  <Button variant="ghost" size="sm" disabled={ocupado}
                  onClick={() => setImagem(null)}
                  className="text-[13px] font-semibold text-primary"
                >
                  Remover foto
                  </Button>
              </div>
            )}

            <Button
              onClick={gerar}
              disabled={ocupado || pedido.trim().length < 10 || (modo === "fala" && (!roteiro.trim() || palavras > limite))}
              className="mt-5 w-full"
            >
              <Sparkles />{criando ? "Criando vídeo…" : modo === "fala" ? "Gerar movimento e fala" : "Gerar cena com IA"}
            </Button>
            <p className="mt-2 text-[12px] text-muted-foreground">
              Cada geração consome créditos de IA. A qualidade da foto influencia o resultado; a sincronização pode variar.
            </p>
          </div>

          <div className="glass min-w-0 rounded-2xl p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold">Seu vídeo</h2>
              <Button variant="ghost" size="sm" onClick={retomar} disabled={ocupado}><RefreshCw />Consultar vídeo</Button>
              {video && (
                <Button variant="ghost" size="sm" onClick={baixar}><Download />Baixar</Button>
              )}
            </div>

            {erro && (
              <p role="alert" className="rounded-xl border border-destructive/40 px-4 py-3 text-[13.5px] text-destructive">
                {erro}
              </p>
            )}

            {!erro && criando && (
              <div className="space-y-3">
                <Progress value={Math.max(progresso, 8)} />
                <p role="status" className="text-[13px] text-primary">
                  Criando movimento e {modo === "fala" ? "fala" : "cena"}… {progresso}%
                </p>
              </div>
            )}

            {!criando && video && (
              <div><video
                src={video}
                controls
                playsInline
                className="mx-auto max-h-[70vh] max-w-full rounded-xl"
              /><ShareCreation url={video} filename="tarte-video.mp4" mime="video/mp4" /></div>
            )}

            {!erro && !criando && !video && (
              <p className="text-sm text-muted-foreground">
                Seu vídeo aparecerá aqui.
              </p>
            )}
          </div>
        </div>
        <VideoNarration generatedVideo={video} />
      </div>
    </div>
  );
}
