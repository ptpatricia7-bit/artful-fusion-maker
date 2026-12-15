import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { meuPainelStatus } from "@/lib/painel.functions";

export function PainelStatus() {
  const buscar = useServerFn(meuPainelStatus);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["painel-status"],
    queryFn: () => buscar(),
  });

  if (isLoading) {
    return <p className="mt-6 text-sm text-muted-foreground">Carregando sua assinatura…</p>;
  }
  if (isError || !data) {
    return (
      <p className="mt-6 text-sm text-muted-foreground">
        Não foi possível carregar sua assinatura agora. Recarregue a página em alguns minutos.
      </p>
    );
  }

  const validade = data.validade
    ? new Date(data.validade).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })
    : null;
  const pct = Math.round((data.creditosRestantes / data.creditosTotal) * 100);

  return (
    <section
      aria-labelledby="assinatura-title"
      className="mt-6 rounded-2xl border border-border p-5"
    >
      <h2 id="assinatura-title" className="font-display text-xl font-semibold">
        Minha assinatura
      </h2>
      {data.admin ? (
        <p className="mt-2 text-sm">
          <strong>Administradora</strong> — acesso total, sem limite de créditos.
        </p>
      ) : data.ativo ? (
        <p className="mt-2 text-sm">
          Plano <strong>{data.plano ?? "ativo"}</strong> — assinatura ativa
          {validade ? (
            <>
              {" "}
              até <strong>{validade}</strong>
            </>
          ) : null}
          . A renovação é automática até você cancelar.
        </p>
      ) : (
        <div className="mt-2 text-sm">
          <p>Você ainda não tem uma assinatura ativa.</p>
          <Link
            to="/planos"
            className="mt-3 inline-flex rounded-full bg-primary px-4 py-2 font-semibold text-primary-foreground transition hover:opacity-90"
          >
            Ver planos e assinar
          </Link>
          <p className="mt-2 text-muted-foreground">
            Já assinou? Entre com o mesmo e-mail usado na compra para liberar o acesso.
          </p>
        </div>
      )}

      {!data.admin && (
        <div className="mt-5">
          <p className="text-sm">
            Créditos de IA deste mês: <strong>{data.creditosRestantes} restantes</strong> de{" "}
            {data.creditosTotal} ({data.creditosUsados} usados)
          </p>
          <div
            className="mt-2 h-2 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuenow={data.creditosRestantes}
            aria-valuemin={0}
            aria-valuemax={data.creditosTotal}
            aria-label="Créditos de IA restantes"
          >
            <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Texto 1 · pesquisa 3 · áudio 2 · imagem 5 · vídeo 5 (máx. 3 vídeos/dia). Os créditos
            renovam no mês seguinte.
          </p>
        </div>
      )}
    </section>
  );
}
