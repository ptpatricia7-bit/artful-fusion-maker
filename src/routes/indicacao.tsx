import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { SUPPORT_WHATSAPP } from "@/lib/ajudante";

export const Route = createFileRoute("/indicacao")({
  head: () => ({
    meta: [
      { title: "Indique o T@arte e ganhe comissão" },
      {
        name: "description",
        content:
          "Indique o T@arte e ganhe 50% no primeiro mês da sua indicada e 30% nos meses seguintes, enquanto ela continuar assinante.",
      },
      { property: "og:title", content: "Indique o T@arte e ganhe comissão" },
      {
        property: "og:description",
        content:
          "50% no primeiro mês e 30% depois, enquanto a indicada continuar assinante. Sem promessa de ganho fácil.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Indicacao,
});

const whatsappUrl = `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(
  "Oi! Quero participar das indicações do T@arte. Meu nome é: ",
)}`;

function Indicacao() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <section className="aurora border-b border-border py-16">
        <div className="mx-auto max-w-3xl px-5 text-center">
          <h1 className="font-display text-4xl font-bold">Indique o T@arte e ganhe comissão</h1>
          <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
            Você ganha <strong className="text-foreground">50% no primeiro mês</strong> de cada
            pessoa que assinar pela sua indicação e{" "}
            <strong className="text-foreground">30% nos meses seguintes</strong>, enquanto ela
            continuar assinante.
          </p>
          <p className="glass mx-auto mt-6 max-w-xl rounded-3xl border-primary/40 p-5 text-[15px] leading-relaxed">
            <strong>Você não precisa assinar para indicar.</strong> Pode participar de leve, no seu
            ritmo e sem meta: é só compartilhar o link e avisar no WhatsApp oficial o seu nome e o
            e-mail da compra de quem assinar. Se quiser assinar para usar o T@arte também, aí é sua
            escolha.
          </p>
        </div>
      </section>

      <section className="py-14">
        <div className="mx-auto max-w-3xl space-y-10 px-5">
          <div className="grid gap-5 md:grid-cols-2">
            <div className="glass rounded-3xl p-7">
              <h2 className="font-display text-lg font-semibold">Plano Mensal</h2>
              <p className="mt-2 text-[13.5px] text-muted-foreground">R$ 37,99 no checkout</p>
              <ul className="mt-5 space-y-2.5 text-[14px] leading-relaxed">
                <li>
                  Primeiro mês: <strong>cerca de R$ 18,50</strong>
                </li>
                <li>
                  Meses seguintes: <strong>cerca de R$ 11,10 por mês</strong>, enquanto ela
                  continuar assinante
                </li>
              </ul>
            </div>
            <div className="glass glow rounded-3xl border-primary/40 p-7">
              <h2 className="font-display text-lg font-semibold">Plano Trimestral</h2>
              <p className="mt-2 text-[13.5px] text-muted-foreground">R$ 97,99 no checkout</p>
              <ul className="mt-5 space-y-2.5 text-[14px] leading-relaxed">
                <li>
                  Primeiro pagamento: <strong>cerca de R$ 48,50</strong>
                </li>
                <li>
                  Renovações seguintes: <strong>cerca de R$ 29,10</strong> a cada renovação,
                  enquanto ela continuar assinante
                </li>
              </ul>
            </div>
          </div>

          <div>
            <h2 className="font-display text-2xl font-bold">Como funciona</h2>
            <ol className="mt-5 space-y-4 text-[14.5px] leading-relaxed text-muted-foreground">
              <li>
                <strong className="text-foreground">Compartilhe o link do T@arte</strong> com sua
                amiga:{" "}
                <span className="break-all text-foreground">artful-fusion-maker.lovable.app</span>.
                Ainda não existe link exclusivo de indicação — o registro é feito à mão, para você
                ter controle.
              </li>
              <li>
                <strong className="text-foreground">Ela assina</strong> o plano mensal ou
                trimestral, usando no cadastro o mesmo e-mail da compra.
              </li>
              <li>
                <strong className="text-foreground">Avisem no WhatsApp oficial</strong> (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline"
                >
                  81 97904-2264
                </a>
                ) o seu nome e o e-mail que ela usou na compra. É assim que a indicação fica
                registrada no seu nome.
              </li>
              <li>
                <strong className="text-foreground">Você recebe por Pix</strong>, via Mercado
                Pago, na chave Pix que você informar. Guarde o comprovante de cada pagamento.
              </li>
            </ol>
          </div>

          <div className="glass rounded-3xl p-7">
            <h2 className="font-display text-lg font-semibold">Regras claras, sem letra miúda</h2>
            <ul className="mt-4 space-y-2.5 text-[14px] leading-relaxed text-muted-foreground">
              <li>
                A comissão só é paga se a pessoa indicada assinar de verdade e continuar assinante.
                Se ela cancelar, a comissão dos meses seguintes para.
              </li>
              <li>
                A assinatura tem garantia de 7 dias. Se houver reembolso, não há comissão daquela
                venda. Por isso, o pagamento pode esperar o fim da garantia — a Tereza decide caso a
                caso.
              </li>
              <li>
                Não há promessa de ganho fácil: quanto você ganha depende de quantas pessoas
                assinarem pela sua indicação e continuarem.
              </li>
              <li>
                Indique só para quem você conhece e conte a verdade sobre a plataforma: ela ajuda a
                pesquisar produtos e criar conteúdo, mas não garante vendas.
              </li>
            </ul>
          </div>

          <div className="text-center">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="glow inline-block rounded-full bg-gradient-neon px-7 py-3.5 text-sm font-semibold text-primary-foreground"
            >
              Quero indicar — falar no WhatsApp
            </a>
            <p className="mt-4 text-[13px] text-muted-foreground">
              Ainda não conhece o T@arte?{" "}
              <Link to="/planos" className="text-primary underline">
                Veja os planos
              </Link>
              .
            </p>
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
