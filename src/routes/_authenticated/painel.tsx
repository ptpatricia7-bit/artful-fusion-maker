import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, UsersRound } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/painel")({
  head: () => ({
    meta: [
      { title: "Painel e minhas afiliações — T@arte" },
      { name: "description", content: "Seu painel T@arte com acesso às suas afiliações, link exclusivo e saldo de comissões." },
      { property: "og:title", content: "Painel e minhas afiliações — T@arte" },
      { property: "og:description", content: "Acesse sua área de afiliados do T@arte, seu link exclusivo e suas comissões." },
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
        <section aria-labelledby="afiliacoes-title" className="mt-10 border-t border-border pt-8">
          <h2 id="afiliacoes-title" className="font-display text-xl font-semibold">Minhas afiliações</h2>
          <div className="mt-5 flex max-w-xl flex-wrap items-center justify-between gap-5 rounded-lg border border-border bg-card p-5">
            <div className="flex items-center gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <UsersRound className="h-6 w-6" aria-hidden="true" />
              </span>
              <h3 className="font-display text-lg font-semibold">T@arte</h3>
            </div>
            <Button asChild variant="outline" className="gap-2">
              <Link to="/indique">Meus afiliados<ArrowUpRight className="h-4 w-4" aria-hidden="true" /></Link>
            </Button>
          </div>
        </section>
      </main>
    </div>
  );
}
