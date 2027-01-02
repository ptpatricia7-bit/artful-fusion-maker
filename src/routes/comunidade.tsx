import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CommunityWhatsAppCard } from "@/components/CommunityWhatsAppCard";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import {
  AURILUNA_PLANS,
  COMMUNITY_PREVIEW_TIPS,
  canDeleteComment,
  displayNameFor,
  validateComment,
  type CommunityComment,
  type CommunityPost,
} from "@/lib/comunidade";

export const Route = createFileRoute("/comunidade")({
  head: () => ({
    meta: [
      { title: "Comunidade Auriluna — dicas para postar e viralizar no TikTok" },
      {
        name: "description",
        content:
          "Comunidade gratuita da Auriluna: dicas para postar vídeo no TikTok, melhorar seu perfil e criar conteúdo com constância. A ferramenta de IA fica dentro, para assinantes.",
      },
      { property: "og:title", content: "Comunidade Auriluna 🌙" },
      {
        property: "og:description",
        content: "Entre grátis, receba dicas e converse com outras criadoras e afiliadas.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Comunidade,
});

const gold = "text-amber-300";
const goldButton =
  "inline-block rounded-full bg-gradient-to-r from-amber-300 to-yellow-500 px-7 py-3.5 text-sm font-bold text-purple-950 shadow-[0_0_24px_rgba(245,197,66,0.35)]";

function Comunidade() {
  const { user, loading } = useAuth();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sending, setSending] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const loadBoard = useCallback(async () => {
    const [postsResult, commentsResult] = await Promise.all([
      supabase
        .from("community_posts")
        .select("id, author_name, title, body, created_at")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("community_comments")
        .select("id, post_id, user_id, author_name, body, created_at")
        .order("created_at", { ascending: true })
        .limit(500),
    ]);
    if (postsResult.error || commentsResult.error) {
      setBoardError("O mural está abrindo. Tente recarregar a página daqui a pouco.");
      return;
    }
    setBoardError(null);
    setPosts(postsResult.data ?? []);
    setComments(commentsResult.data ?? []);
  }, []);

  useEffect(() => {
    if (!user) return;
    void loadBoard();
    void supabase
      .rpc("has_role", { _user_id: user.id, _role: "admin" })
      .then(({ data }) => setIsAdmin(data === true));
  }, [user, loadBoard]);

  async function deleteComment(comment: CommunityComment) {
    if (!user || deleting) return;
    if (!window.confirm("Apagar este comentário? Ele some do mural para todo mundo.")) return;
    setDeleting(comment.id);
    const { data, error } = await supabase
      .from("community_comments")
      .delete()
      .eq("id", comment.id)
      .select("id");
    setDeleting(null);
    if (error || !data || data.length === 0) {
      setBoardError("Não consegui apagar o comentário agora. Tente de novo.");
      return;
    }
    setComments((current) => current.filter((c) => c.id !== comment.id));
  }

  async function sendComment(event: FormEvent, postId: string) {
    event.preventDefault();
    if (!user || sending) return;
    let body: string;
    try {
      body = validateComment(drafts[postId] ?? "");
    } catch (error) {
      setBoardError(error instanceof Error ? error.message : "Comentário inválido.");
      return;
    }
    setSending(postId);
    const { error } = await supabase.from("community_comments").insert({
      post_id: postId,
      user_id: user.id,
      author_name: displayNameFor(user),
      body,
    });
    setSending(null);
    if (error) {
      setBoardError("Não consegui enviar seu comentário agora. Tente de novo.");
      return;
    }
    setDrafts((current) => ({ ...current, [postId]: "" }));
    await loadBoard();
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <section className="border-b border-purple-500/30 bg-gradient-to-b from-purple-950 via-[#2a0a4a] to-background py-16">
        <div className="mx-auto max-w-3xl px-5 text-center">
          <p className={`text-sm font-semibold tracking-widest uppercase ${gold}`}>Lua Dourada</p>
          <h1 className="font-display mt-3 text-4xl font-bold">
            Comunidade <span className={gold}>Auriluna</span> 🌙
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
            Um lugar gratuito para afiliadas e criadoras aprenderem a postar vídeo no TikTok,
            melhorar o perfil e criar conteúdo com constância — juntas, sem promessa de ganho fácil.
          </p>
          {!loading && !user && (
            <div className="mt-7">
              <Link to="/entrar" search={{ redirecionar: "/comunidade" }} className={goldButton}>
                Entrar grátis na comunidade
              </Link>
              <p className="mt-3 text-[13px] text-muted-foreground">
                Cadastro gratuito com e-mail. A ferramenta de IA é para assinantes, aqui dentro.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="py-14">
        <div className="mx-auto max-w-3xl space-y-10 px-5">
          {!loading && !user && (
            <div>
              <h2 className="font-display text-2xl font-bold">Um gostinho das dicas</h2>
              <div className="mt-5 grid gap-5 md:grid-cols-3">
                {COMMUNITY_PREVIEW_TIPS.map((tip) => (
                  <div key={tip.title} className="glass rounded-3xl border-purple-500/30 p-6">
                    <h3 className={`font-display font-semibold ${gold}`}>{tip.title}</h3>
                    <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
                      {tip.body}
                    </p>
                  </div>
                ))}
              </div>
              <p className="mt-5 text-center text-[14px] text-muted-foreground">
                O mural completo, com conversa entre as membros, abre depois do cadastro gratuito.
              </p>
            </div>
          )}

          {!loading && user && (
            <div>
              <h2 className="font-display text-2xl font-bold">Mural da comunidade</h2>
              {boardError && (
                <p className="glass mt-4 rounded-2xl border-amber-400/40 p-4 text-[14px]">
                  {boardError}
                </p>
              )}
              <div className="mt-6 space-y-6">
                {posts.map((post) => {
                  const postComments = comments.filter((c) => c.post_id === post.id);
                  return (
                    <article key={post.id} className="glass rounded-3xl border-purple-500/30 p-7">
                      <p className={`text-[12px] font-semibold tracking-wide uppercase ${gold}`}>
                        {post.author_name}
                      </p>
                      <h3 className="font-display mt-1 text-xl font-bold">{post.title}</h3>
                      <p className="mt-3 text-[14.5px] leading-relaxed whitespace-pre-line text-muted-foreground">
                        {post.body}
                      </p>
                      <div className="mt-5 space-y-3 border-t border-border pt-4">
                        {postComments.map((comment) => (
                          <p key={comment.id} className="text-[14px] leading-relaxed">
                            <strong>{comment.author_name || "Membro"}:</strong>{" "}
                            <span className="text-muted-foreground">{comment.body}</span>
                            {canDeleteComment(comment, user.id, isAdmin) && (
                              <button
                                type="button"
                                disabled={deleting === comment.id}
                                onClick={() => void deleteComment(comment)}
                                className="ml-2 text-[12px] font-semibold text-red-300 underline-offset-2 hover:underline disabled:opacity-60"
                              >
                                {deleting === comment.id ? "Apagando…" : "Apagar"}
                              </button>
                            )}
                          </p>
                        ))}
                        <form
                          onSubmit={(event) => void sendComment(event, post.id)}
                          className="flex gap-2"
                        >
                          <input
                            value={drafts[post.id] ?? ""}
                            onChange={(event) =>
                              setDrafts((current) => ({
                                ...current,
                                [post.id]: event.target.value,
                              }))
                            }
                            placeholder="Comenta aqui 👇"
                            maxLength={1000}
                            className="min-w-0 flex-1 rounded-full border border-border bg-background px-4 py-2.5 text-sm"
                          />
                          <button
                            type="submit"
                            disabled={sending === post.id}
                            className="rounded-full bg-gradient-to-r from-amber-300 to-yellow-500 px-5 py-2.5 text-sm font-bold text-purple-950 disabled:opacity-60"
                          >
                            Enviar
                          </button>
                        </form>
                      </div>
                    </article>
                  );
                })}
                {!boardError && posts.length === 0 && (
                  <p className="text-[14px] text-muted-foreground">
                    Carregando o mural da comunidade…
                  </p>
                )}
              </div>
            </div>
          )}

          <CommunityWhatsAppCard />

          <div className="glass rounded-3xl border-amber-400/40 p-7 text-center">
            <h2 className="font-display text-2xl font-bold">
              Materiais <span className={gold}>prontos</span> para postar 🎬
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-[14.5px] leading-relaxed text-muted-foreground">
              Vídeos prontos dos produtos e ganchos escritos para você pegar e postar no TikTok, sem
              começar do zero. É gratuito para as membros da comunidade.
            </p>
            <div className="mt-6">
              <Link to="/comunidade/materiais" className={goldButton}>
                Pegar materiais prontos
              </Link>
            </div>
          </div>

          <div className="glass glow rounded-3xl border-purple-500/40 p-7">
            <h2 className="font-display text-2xl font-bold">
              A ferramenta <span className={gold}>Auriluna</span>, aqui dentro
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-muted-foreground">
              Para quem quer ir além das dicas: pesquisa de produtos em alta em fontes públicas,
              roteiros, imagens e áudios com IA para o seu conteúdo. São{" "}
              <strong className="text-foreground">80 créditos de IA por mês</strong>, garantia de{" "}
              <strong className="text-foreground">7 dias</strong> e liberação usando o{" "}
              <strong className="text-foreground">mesmo e-mail da compra</strong> no cadastro. A
              ferramenta ajuda você a criar — ela não garante vendas.
            </p>
            <div className="mt-6 grid gap-5 md:grid-cols-2">
              {AURILUNA_PLANS.map((plan) => (
                <div key={plan.name} className="rounded-3xl border border-border p-6">
                  <h3 className="font-display font-semibold">Plano {plan.name}</h3>
                  <p className={`font-display mt-2 text-3xl font-bold ${gold}`}>{plan.price}</p>
                  <p className="mt-1 text-[13px] text-muted-foreground">{plan.checkoutTotal}</p>
                </div>
              ))}
            </div>
            <div className="mt-7 text-center">
              <Link to="/planos" className={goldButton}>
                Ver planos e assinar
              </Link>
            </div>
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
