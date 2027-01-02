import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { creationFile, shareCreationFile } from "@/lib/share-creation";

type Props = { title?: string } & (
  | { text: string; url?: never; filename?: never; mime?: never }
  | { text?: never; url: string; filename: string; mime: string }
);

export function ShareCreation({ title = "Criação Auriluna", text, url, filename, mime }: Props) {
  const [prepared, setPrepared] = useState<{ url: string; file: File } | null>(null);
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);
  useEffect(() => {
    setNotice(""); setFailed(false); setPrepared(null);
    if (!url || !filename || !mime) return;
    let active = true;
    void creationFile(url, filename, mime).then((file) => {
      if (active) setPrepared({ url, file });
    }).catch(() => {
      if (active) { setFailed(true); setNotice("Não foi possível preparar o envio. Use o botão de baixar e anexe o arquivo no WhatsApp."); }
    });
    return () => { active = false; };
  }, [url, filename, mime, text]);

  const send = async () => {
    if (!prepared || prepared.url !== url) return;
    setNotice(""); setSending(true);
    try {
      const result = await shareCreationFile(prepared.file, title);
      if (result === "downloaded") setNotice("Arquivo baixado. Abra o WhatsApp e anexe no contato ou grupo que você escolher.");
    } catch { setNotice("Não foi possível enviar. Baixe o arquivo e anexe no WhatsApp."); }
    finally { setSending(false); }
  };

  return <div className="mt-4 min-w-0">
    {text !== undefined ? <Button asChild variant="outline" size="sm"><a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><MessageCircle />Enviar no WhatsApp</a></Button> : <Button variant="outline" size="sm" disabled={!prepared || prepared.url !== url || sending || failed} onClick={send}><MessageCircle />{sending ? "Abrindo…" : !prepared && !failed ? "Preparando arquivo…" : "Enviar no WhatsApp"}</Button>}
    {notice && <p role="status" className="mt-2 text-sm text-muted-foreground">{notice}</p>}
  </div>;
}