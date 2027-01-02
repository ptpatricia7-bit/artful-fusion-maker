import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { AffiliateLinks } from "@/components/AffiliateLinks";
import { PainelStatus } from "@/components/PainelStatus";

export const Route = createFileRoute("/_authenticated/painel")({
  head: () => ({
    meta: [
      { title: "Painel e minhas afiliações — Auriluna" },
      { name: "description", content: "Veja os produtos selecionados e seus links de compra no painel Auriluna." },
      { property: "og:title", content: "Painel e minhas afiliações — Auriluna" },
      { property: "og:description", content: "Encontre produtos selecionados e acesse seus links de compra." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Painel,
});

function Painel() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 py-10">
        <h1 className="font-display text-3xl font-bold">Painel</h1>
        <PainelStatus />
        <section aria-labelledby="afiliacoes-title" className="mt-10 border-t border-border pt-8">
          <h2 id="afiliacoes-title" className="font-display text-xl font-semibold">Minhas afiliações</h2>
          <p className="mt-3 max-w-2xl text-sm text-muted-foreground">Produtos que indico como afiliada. A compra é feita no site da empresa ou plataforma; consulte lá as condições de garantia e reembolso.</p>
          <AffiliateLinks />
        </section>
      </main>
    </div>
  );
}
