import { useEffect, useRef, useState } from "react";
import { Download, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ShareCreation } from "@/components/ShareCreation";
import { supabase } from "@/integrations/supabase/client";
import { composeNarration } from "@/lib/video-narration";

export function VideoNarration({ generatedVideo }: { generatedVideo: string | null }) {
  const [script, setScript] = useState("Imagine desenvolver sua rede e utilizar seus ganhos recorrentes para:\n\nZerar a conta de telefone;\nPagar o gás de cozinha;\nPagar a conta de energia;\nPagar a conta de água;\nAbastecer seu veículo;\nFazer as compras do supermercado;\nPagar o condomínio;\nPagar a parcela do carro;\nPagar o aluguel da casa.");
  const [voice, setVoice] = useState("Kore");
  const [uploaded, setUploaded] = useState<string | null>(null);
  const [speech, setSpeech] = useState<{ blob: Blob; url: string } | null>(null);
  const [result, setResult] = useState<{ url: string; mime: string } | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const urls = useRef<string[]>([]);
  const track = (blob: Blob) => { const url = URL.createObjectURL(blob); urls.current.push(url); return url; };
  useEffect(() => () => urls.current.forEach(url => URL.revokeObjectURL(url)), []);
  useEffect(() => { setResult(null); }, [generatedVideo]);
  const video = uploaded ?? generatedVideo;
  const generate = async () => {
    setBusy("Gerando narração…"); setError(""); setSpeech(null); setResult(null);
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Entre novamente para criar a narração.");
      const response = await fetch("/api/audio", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify({ texto: script.trim(), voz: voice }) });
      if (!response.ok) { const body = await response.json() as { erro?: string }; throw new Error(body.erro || "Não foi possível criar a narração."); }
      const blob = await response.blob();
      if (!blob.size || !blob.type.startsWith("audio/")) throw new Error("Não foi possível obter a narração. Seu roteiro foi mantido.");
      setSpeech({ blob, url: track(blob) });
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível criar a narração."); }
    finally { setBusy(""); }
  };
  const combine = async () => {
    if (!video || !speech) return;
    setBusy("Juntando vídeo e narração…"); setError(""); setResult(null);
    try { const blob = await composeNarration(video, speech.blob); setResult({ url: track(blob), mime: blob.type }); }
    catch (e) { setError(e instanceof Error ? e.message : "Não foi possível juntar o vídeo e a narração."); }
    finally { setBusy(""); }
  };
  const filename = result?.mime.startsWith("video/mp4") ? "tarte-narrado.mp4" : "tarte-narrado.webm";
  return <section className="mt-8 border-t border-border pt-6">
    <h2 className="flex items-center gap-2 font-display text-xl font-semibold"><Volume2 className="h-5 w-5 text-primary" />Narração do roteiro</h2>
    <div className="mt-4 grid min-w-0 gap-6 lg:grid-cols-2">
      <div className="min-w-0 space-y-4">
        <label className="block text-sm text-muted-foreground">Roteiro para falar<textarea value={script} disabled={Boolean(busy)} onChange={e => { setScript(e.target.value); setSpeech(null); setResult(null); }} rows={7} maxLength={3000} placeholder="Cole aqui o texto completo que deve ser narrado em português." className="mt-2 w-full rounded-md border border-input bg-secondary/40 p-3 text-foreground" /></label>
        <label className="block text-sm text-muted-foreground">Voz<select value={voice} disabled={Boolean(busy)} onChange={e => { setVoice(e.target.value); setSpeech(null); setResult(null); }} className="mt-2 w-full rounded-md border border-input bg-secondary p-2 text-foreground"><option>Kore</option><option>Puck</option></select></label>
        <label className="block text-sm text-muted-foreground">Vídeo já criado (opcional)<input type="file" accept="video/*" disabled={Boolean(busy)} onChange={e => { const file = e.target.files?.[0]; if (file) { setUploaded(track(file)); setResult(null); } }} className="mt-2 block w-full min-w-0 text-xs" /></label>
        {uploaded && <Button variant="ghost" size="sm" disabled={Boolean(busy)} onClick={() => { setUploaded(null); setResult(null); }}>Usar vídeo gerado nesta página</Button>}
        <Button onClick={generate} disabled={Boolean(busy) || script.trim().length < 3}><Volume2 />Gerar narração com IA</Button>
      </div>
      <div className="min-w-0 space-y-4">
        <p className="text-sm text-muted-foreground">A narração substitui o som original. Se a fala for mais longa, a última imagem permanece até ela terminar. Não há sincronização dos lábios.</p>
        {busy && <p role="status" className="text-sm text-primary">{busy} Mantenha esta página aberta.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {speech && <><audio controls src={speech.url} className="w-full" /><Button variant="outline" disabled={Boolean(busy) || !video} onClick={combine}>Juntar narração ao vídeo</Button>{!video && <p className="text-sm text-muted-foreground">Escolha um vídeo ou gere a cena acima.</p>}</>}
        {result && <><video controls playsInline src={result.url} className="max-h-[60vh] w-full rounded-md" /><Button asChild variant="outline"><a href={result.url} download={filename}><Download />Baixar vídeo narrado</a></Button><ShareCreation url={result.url} filename={filename} mime={result.mime} /></>}
      </div>
    </div>
  </section>;
}