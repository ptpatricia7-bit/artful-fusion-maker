import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { planos } from "@/lib/tarte-data";
import { UsdtPayment } from "@/components/UsdtPayment";

export const Route = createFileRoute("/planos")({
  head: () => ({
    meta: [
      { title: "Planos e preços — Auriluna" },
      {
        name: "description",
        content:
          "Mensal R$ 37 ou Trimestral R$ 97, com pesquisa de produtos, roteiros, imagens e vídeos com IA.",
      },
      { property: "og:title", content: "Planos e preços — Auriluna" },
      {
        property: "og:description",
        content: "Acesso completo ao painel e aos roteiros com IA. Compare os três planos da Auriluna.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Planos,
});

function Planos() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <section className="aurora border-b border-border py-16">
        <div className="mx-auto max-w-6xl px-5 text-center">
          <h1 className="font-display text-4xl font-bold">Escolha seu acesso</h1>
          <p className="mx-auto mt-4 max-w-xl text-[15px] text-muted-foreground">
            Todos os planos incluem pesquisa de produtos com fontes públicas,
            roteiros e ferramentas de conteúdo com IA.
          </p>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto grid max-w-6xl gap-5 px-5 md:grid-cols-2">
          {planos.map((p) => (
            <div
              key={p.nome}
              className={`glass relative flex flex-col rounded-3xl p-7 ${
                p.destaque ? "glow border-primary/40" : ""
              }`}
            >
              {p.destaque && (
                <span className="absolute -top-3 left-7 rounded-full bg-gradient-neon px-3 py-1 text-xs font-semibold text-primary-foreground">
                  Mais escolhido
                </span>
              )}
              <h2 className="font-display text-lg font-semibold">{p.nome}</h2>
              <p className="mt-3">
                <span className="font-display text-4xl font-bold">{p.preco}</span>
                <span className="text-sm text-muted-foreground">{p.ciclo}</span>
              </p>
              <p className="mt-2 text-[13.5px] text-muted-foreground">{p.resumo}</p>
              <ul className="mt-6 flex-1 space-y-2.5">
                {p.itens.map((i) => (
                  <li key={i} className="flex gap-2.5 text-[14px] leading-relaxed">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    {i}
                  </li>
                ))}
              </ul>
              {"checkout" in p && p.checkout ? (
                <a href={p.checkout} target="_blank" rel="noopener noreferrer" className={`mt-7 rounded-full py-3 text-center text-sm font-semibold ${
                  p.destaque
                    ? "bg-gradient-neon text-primary-foreground"
                    : "border border-border text-foreground"
                }`}
>
                  Garantir acesso
                </a>
              ) : (
              <Link
                to="/entrar"
                className={`mt-7 rounded-full py-3 text-center text-sm font-semibold ${
                  p.destaque
                    ? "bg-gradient-neon text-primary-foreground"
                    : "border border-border text-foreground"
                }`}
              >
                Garantir acesso
              </Link>
              )}
              <UsdtPayment plano={p.nome} preco={p.preco} />
            </div>
          ))}
        </div>
        <p className="mx-auto mt-8 max-w-3xl text-center text-[13px] leading-relaxed text-muted-foreground">
          No checkout da Cakto, o total é R$ 37,99 no mensal e R$ 97,99 no
          trimestral, incluindo taxa de serviço de R$ 0,99. A assinatura renova
          automaticamente até você cancelar e tem garantia de 7 dias. Use o
          mesmo e-mail da compra para liberar o acesso.
        </p>
        <p className="mx-auto mt-4 max-w-3xl text-center text-[13.5px] leading-relaxed text-muted-foreground">
          Quer indicar a Auriluna para uma amiga? Você ganha 50% no primeiro mês
          dela e 30% nos meses seguintes, enquanto ela continuar assinante.{" "}
          <Link to="/indicacao" className="font-semibold text-primary underline">
            Veja como funciona a indicação
          </Link>
          .
        </p>
      </section>
      <SiteFooter />
    </div>
  );
}
