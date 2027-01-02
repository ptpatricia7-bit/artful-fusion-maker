import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { AppNav } from "@/components/AppNav";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { liberarAcessoManual } from "@/lib/admin-access.functions";
import { AffiliateLinks } from "@/components/AffiliateLinks";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Painel do administrador — Auriluna" },
      { name: "description", content: "Gerencie pagamentos, acessos, planos e comissões da Auriluna." },
      { property: "og:title", content: "Painel do administrador — Auriluna" },
      { property: "og:description", content: "Gerencie pagamentos, acessos, planos e comissões da Auriluna." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Admin,
});

const campo = "mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm";

function Admin() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const liberarAcesso = useServerFn(liberarAcessoManual);
  const [msg, setMsg] = useState("");
  const [pixMsg, setPixMsg] = useState("");
  const [usdtMsg, setUsdtMsg] = useState("");
  const [usdt, setUsdt] = useState({ usdt_wallet: "", usdt_network: "BEP20" });
  const [acessoMsg, setAcessoMsg] = useState("");
  const [pix, setPix] = useState({ pix_key: "", pix_holder: "", whatsapp: "" });
  const [emailCompra, setEmailCompra] = useState("");
  const [planoAcesso, setPlanoAcesso] = useState("");

  const isAdmin = useQuery({
    queryKey: ["is-admin", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return false;
      const { data } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
      return !!data;
    },
  });

  const cfg = useQuery({
    queryKey: ["admin", "config"],
    enabled: isAdmin.data === true,
    queryFn: async () => {
      const [c, p, pagamento] = await Promise.all([
        supabase.from("commission_settings").select("*").eq("id", 1).maybeSingle(),
        supabase.from("subscription_plans").select("*").order("billing_months"),
        supabase.from("payment_settings").select("*").eq("id", 1).maybeSingle(),
      ]);
      if (c.error) throw c.error;
      if (p.error) throw p.error;
      if (pagamento.error) throw pagamento.error;
      return { comissao: c.data, planos: p.data ?? [], pagamento: pagamento.data };
    },
  });

  const [c, setC] = useState({ network_depth: 2, l1: "30", l2: "10", hold: "7", enabled: false });
  const [planos, setPlanos] = useState<{ id: string; name: string; preco: string; active: boolean }[]>([]);

  useEffect(() => {
    if (!cfg.data) return;
    const k = cfg.data.comissao;
    if (k) setC({ network_depth: k.network_depth, l1: String(k.level1_bps / 100), l2: String(k.level2_bps / 100), hold: String(k.hold_days), enabled: k.enabled });
    setPlanos(cfg.data.planos.map((p) => ({ id: p.id, name: p.name, preco: (p.price_cents / 100).toFixed(2), active: p.active })));
    setPix({
      pix_key: cfg.data.pagamento?.pix_key ?? "",
      pix_holder: cfg.data.pagamento?.pix_holder ?? "",
      whatsapp: cfg.data.pagamento?.whatsapp ?? "",
    });
    setUsdt({
      usdt_wallet: cfg.data.pagamento?.usdt_wallet ?? "",
      usdt_network: cfg.data.pagamento?.usdt_network ?? "BEP20",
    });
    const primeiroPlano = cfg.data.planos.find((p) => p.active) ?? cfg.data.planos[0];
    if (primeiroPlano) setPlanoAcesso((atual) => atual || primeiroPlano.id);
  }, [cfg.data]);

  const salvar = useMutation({
    mutationFn: async () => {
      const l1 = Math.round(Number(c.l1) * 100), l2 = c.network_depth === 2 ? Math.round(Number(c.l2) * 100) : 0;
      if (!(l1 >= 0 && l2 >= 0 && l1 + l2 < 10000)) throw new Error("A soma das comissões precisa ser menor que 100%.");
      if (!(Number(c.hold) >= 7)) throw new Error("A carência mínima é de 7 dias.");
      const { error } = await supabase.from("commission_settings").upsert({ id: 1, network_depth: c.network_depth, level1_bps: l1, level2_bps: l2, hold_days: Number(c.hold), enabled: c.enabled });
      if (error) throw new Error("Não foi possível salvar as comissões.");
      for (const p of planos) {
        const cents = Math.round(Number(p.preco.replace(",", ".")) * 100);
        if (!(cents >= 0)) throw new Error(`Preço inválido em ${p.name}.`);
        const { error: e } = await supabase.from("subscription_plans").update({ name: p.name, price_cents: cents, active: p.active }).eq("id", p.id);
        if (e) throw new Error(`Não foi possível salvar o plano ${p.name}.`);
      }
    },
    onSuccess: () => { setMsg("Alterações salvas."); qc.invalidateQueries({ queryKey: ["admin"] }); },
    onError: (e: Error) => setMsg(e.message),
  });

  const salvarPix = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("payment_settings").upsert({
        id: 1,
        pix_key: pix.pix_key.trim() || null,
        pix_holder: pix.pix_holder.trim() || null,
        whatsapp: pix.whatsapp.trim() || null,
      });
      if (error) throw new Error("Não foi possível salvar os dados de pagamento.");
    },
    onSuccess: () => {
      setPixMsg("Dados de pagamento salvos.");
      void qc.invalidateQueries({ queryKey: ["admin", "config"] });
    },
    onError: (e: Error) => setPixMsg(e.message),
  });

  const salvarUsdt = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("payment_settings").upsert({
        id: 1,
        usdt_wallet: usdt.usdt_wallet.trim() || null,
        usdt_network: usdt.usdt_wallet.trim() ? usdt.usdt_network : null,
      });
      if (error) throw new Error("Não foi possível salvar os dados de USDT.");
    },
    onSuccess: () => {
      setUsdtMsg("Dados de USDT salvos.");
      void qc.invalidateQueries({ queryKey: ["admin", "config"] });
    },
    onError: (e: Error) => setUsdtMsg(e.message),
  });

  const liberar = useMutation({
    mutationFn: async () => {
      const resultado = await liberarAcesso({ data: { email: emailCompra, planId: planoAcesso } });
      if (!resultado.ok) throw new Error(resultado.msg);
      return resultado.msg;
    },
    onSuccess: (mensagem) => {
      setAcessoMsg(mensagem);
      setEmailCompra("");
    },
    onError: (e: Error) => setAcessoMsg(e.message || "Não foi possível liberar o acesso agora."),
  });

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <AppNav />
      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="font-display text-3xl font-semibold">Painel do administrador</h1>
        {isAdmin.isLoading ? (
          <p className="mt-6 text-muted-foreground">Verificando acesso…</p>
        ) : !isAdmin.data ? (
          <p className="mt-6 rounded-xl border border-border bg-card p-5 text-muted-foreground">
            Esta área é só para administradores. Sua conta ainda não tem esse acesso.
          </p>
        ) : cfg.isError ? (
          <p className="mt-6 rounded-xl border border-destructive/40 bg-card p-5 text-destructive">
            Não foi possível carregar as configurações. Recarregue a página para tentar novamente.
          </p>
        ) : (
          <div className="mt-8 space-y-8">
            <section className="border-t border-border pt-6">
              <h2 className="font-display text-xl font-semibold">Meus links de afiliação</h2>
              <AffiliateLinks editable />
            </section>
            <section className="rounded-2xl border border-border bg-card p-6">
              <h2 className="font-display text-xl font-semibold">Recebimento por Pix</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Estes são os dados que você usa para receber e conversar com o comprador.
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-sm sm:col-span-2">Chave Pix
                  <input className={campo} value={pix.pix_key} maxLength={140} onChange={(e) => setPix({ ...pix, pix_key: e.target.value })} placeholder="CPF, e-mail, telefone ou chave aleatória" />
                </label>
                <label className="text-sm">Titular da conta
                  <input className={campo} value={pix.pix_holder} maxLength={120} autoComplete="name" onChange={(e) => setPix({ ...pix, pix_holder: e.target.value })} placeholder="Nome de quem recebe" />
                </label>
                <label className="text-sm">WhatsApp
                  <input className={campo} type="tel" value={pix.whatsapp} maxLength={30} autoComplete="tel" onChange={(e) => setPix({ ...pix, whatsapp: e.target.value })} placeholder="(00) 00000-0000" />
                </label>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-4">
                <Button onClick={() => { setPixMsg(""); salvarPix.mutate(); }} disabled={salvarPix.isPending}>
                  {salvarPix.isPending ? "Salvando…" : "Salvar dados de pagamento"}
                </Button>
                {pixMsg && <span className="text-sm text-muted-foreground" role="status">{pixMsg}</span>}
              </div>
            </section>

            <section className="border-t border-border pt-6">
              <h2 className="font-display text-xl font-semibold">Recebimento em USDT</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="min-w-0 text-sm sm:col-span-2">Endereço público da carteira USDT
                  <input className={campo} value={usdt.usdt_wallet} maxLength={200} autoComplete="off" spellCheck={false} onChange={(e) => setUsdt({ ...usdt, usdt_wallet: e.target.value })} placeholder="0x…" />
                </label>
                <label className="text-sm">Rede de recebimento
                  <select className={campo} value={usdt.usdt_network} onChange={(e) => setUsdt({ ...usdt, usdt_network: e.target.value })}>
                    <option value="BEP20">BEP20 (BNB Smart Chain)</option>
                  </select>
                </label>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">Envie somente USDT pela rede BEP20. Não informe chave privada nem palavras de recuperação. Confira o recebimento na carteira antes de liberar o acesso.</p>
              <div className="mt-4 flex flex-wrap items-center gap-4">
                <Button onClick={() => { setUsdtMsg(""); salvarUsdt.mutate(); }} disabled={salvarUsdt.isPending}>
                  {salvarUsdt.isPending ? "Salvando…" : "Salvar dados de USDT"}
                </Button>
                {usdtMsg && <span className="text-sm text-muted-foreground" role="status">{usdtMsg}</span>}
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-card p-6">
              <h2 className="font-display text-xl font-semibold">Liberar acesso de um comprador</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Confira o pagamento e informe o mesmo e-mail que o comprador usou para criar a conta na Auriluna.
              </p>
              <div className="mt-4 grid items-end gap-4 sm:grid-cols-2">
                <label className="text-sm">E-mail da compra
                  <input className={campo} type="email" value={emailCompra} maxLength={200} autoComplete="email" onChange={(e) => setEmailCompra(e.target.value)} placeholder="comprador@email.com" />
                </label>
                <label className="text-sm">Plano contratado
                  <select className={campo} value={planoAcesso} onChange={(e) => setPlanoAcesso(e.target.value)}>
                    {planos.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </label>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-4">
                <Button onClick={() => { setAcessoMsg(""); liberar.mutate(); }} disabled={liberar.isPending || !emailCompra.trim() || !planoAcesso}>
                  {liberar.isPending ? "Liberando…" : "Liberar acesso"}
                </Button>
                {acessoMsg && <span className="text-sm text-muted-foreground" role="status">{acessoMsg}</span>}
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-card p-6">
              <h2 className="font-display text-xl font-semibold">Rede e comissões</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-sm">Níveis da rede
                  <select className={campo} value={c.network_depth} onChange={(e) => setC({ ...c, network_depth: Number(e.target.value) })}>
                    <option value={1}>1 nível</option><option value={2}>2 níveis</option>
                  </select>
                </label>
                <label className="text-sm">Carência (dias)
                  <input className={campo} type="number" min={7} value={c.hold} onChange={(e) => setC({ ...c, hold: e.target.value })} />
                </label>
                <label className="text-sm">Comissão nível 1 (%)
                  <input className={campo} type="number" step="0.1" value={c.l1} onChange={(e) => setC({ ...c, l1: e.target.value })} />
                </label>
                <label className="text-sm">Comissão nível 2 (%)
                  <input className={campo} type="number" step="0.1" disabled={c.network_depth === 1} value={c.l2} onChange={(e) => setC({ ...c, l2: e.target.value })} />
                </label>
              </div>
              <label className="mt-4 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={c.enabled} onChange={(e) => setC({ ...c, enabled: e.target.checked })} />
                Comissões ativas (passam a valer quando a cobrança real estiver ligada)
              </label>
            </section>
            <section className="rounded-2xl border border-border bg-card p-6">
              <h2 className="font-display text-xl font-semibold">Planos</h2>
              <div className="mt-4 space-y-3">
                {planos.map((p, i) => (
                  <div key={p.id} className="grid items-center gap-3 sm:grid-cols-[1fr_140px_auto]">
                    <input aria-label={`Nome do plano ${i + 1}`} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" value={p.name} onChange={(e) => setPlanos(planos.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
                    <input aria-label={`Preço do plano ${p.name}`} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" value={p.preco} onChange={(e) => setPlanos(planos.map((x, j) => j === i ? { ...x, preco: e.target.value } : x))} />
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={p.active} onChange={(e) => setPlanos(planos.map((x, j) => j === i ? { ...x, active: e.target.checked } : x))} /> Ativo
                    </label>
                  </div>
                ))}
              </div>
            </section>
            <div className="flex items-center gap-4">
              <Button onClick={() => { setMsg(""); salvar.mutate(); }} disabled={salvar.isPending}>
                {salvar.isPending ? "Salvando…" : "Salvar alterações"}
              </Button>
              {msg && <span className="text-sm text-muted-foreground">{msg}</span>}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
