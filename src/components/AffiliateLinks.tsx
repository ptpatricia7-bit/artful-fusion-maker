import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { affiliateLinksQuery, validateAffiliateLink } from "@/lib/affiliate-links";

export function AffiliateLinks({ editable = false }: { editable?: boolean }) {
  const links = useQuery(affiliateLinksQuery);
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      const values = validateAffiliateLink(title, url);
      const { error } = await supabase.from("featured_affiliate_links").insert({ ...values, position: (links.data?.length ?? 0) });
      if (error) throw new Error("Não foi possível salvar o link.");
    },
    onSuccess: () => { setTitle(""); setUrl(""); setMessage("Link adicionado."); void qc.invalidateQueries(affiliateLinksQuery); },
    onError: (e: Error) => setMessage(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("featured_affiliate_links").delete().eq("id", id);
      if (error) throw new Error("Não foi possível remover o link.");
    },
    onSuccess: () => { setMessage("Link removido."); void qc.invalidateQueries(affiliateLinksQuery); },
    onError: (e: Error) => setMessage(e.message),
  });
  return <>
    {editable && <form className="mt-5 grid gap-4" onSubmit={(e) => { e.preventDefault(); setMessage(""); save.mutate(); }}>
      <label className="text-sm">Nome do produto<input className="mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required /></label>
      <label className="text-sm">Seu link de afiliada<input type="url" className="mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" maxLength={500} required /></label>
      <Button className="justify-self-start" type="submit" disabled={save.isPending}><Plus />{save.isPending ? "Salvando…" : "Adicionar link"}</Button>
    </form>}
    {message && <p role="status" className="mt-3 text-sm text-muted-foreground">{message}</p>}
    {links.isPending ? <p className="mt-5 text-sm text-muted-foreground">Carregando produtos…</p> : links.isError ? <p role="alert" className="mt-5 text-sm text-destructive">{links.error.message}</p> : links.data.length === 0 ? <p className="mt-5 text-sm text-muted-foreground">Nenhum produto cadastrado.</p> :
      <div className="mt-5 grid gap-4 sm:grid-cols-2">{links.data.map((link) => <article key={link.id} className="flex min-w-0 flex-col items-start gap-4 rounded-lg border border-border bg-card p-5">
        <h3 className="break-words font-display text-lg font-semibold">{link.title}</h3>
        <div className="mt-auto flex w-full items-center justify-between gap-2">
          <Button asChild variant="outline"><a href={link.url} target="_blank" rel="noopener noreferrer sponsored">Ver produto<ArrowUpRight /></a></Button>
          {editable && <Button variant="ghost" size="icon" aria-label={`Remover ${link.title}`} title="Remover link" disabled={remove.isPending} onClick={() => { if (window.confirm(`Remover o link de ${link.title}?`)) remove.mutate(link.id); }}><Trash2 /></Button>}
        </div>
      </article>)}</div>}
  </>;
}