import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CommunityWhatsAppCard } from "@/components/CommunityWhatsAppCard";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import {
  B4YOU_INVITE_KEY,
  MATERIALS_BUCKET,
  isHttpsUrl,
  materialFileName,
  validateMaterial,
  validateVideoFile,
  type CommunityMaterial,
} from "@/lib/materiais";

export const Route = createFileRoute("/comunidade_/materiais")({
  head: () => ({
    meta: [
      { title: "Materiais prontos — Comunidade Auriluna" },
      {
        name: "description",
        content:
          "Vídeos prontos e ganchos para as membros da Comunidade Auriluna pegarem e postarem no TikTok. Entrada gratuita.",
      },
      { property: "og:title", content: "Materiais prontos · Comunidade Auriluna 🌙" },
      {
        property: "og:description",
        content: "Entre grátis na comunidade e pegue vídeos prontos com gancho para postar.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MateriaisProntos,
});

const gold = "text-amber-300";
const goldButton =
  "inline-block rounded-full bg-gradient-to-r from-amber-300 to-yellow-500 px-7 py-3.5 text-sm font-bold text-purple-950 shadow-[0_0_24px_rgba(245,197,66,0.35)]";
const smallGoldButton =
  "rounded-full bg-gradient-to-r from-amber-300 to-yellow-500 px-5 py-2.5 text-sm font-bold text-purple-950 disabled:opacity-60";
const ghostButton =
  "rounded-full border border-purple-500/40 px-5 py-2.5 text-sm font-semibold disabled:opacity-60";
const inputClass = "w-full rounded-2xl border border-border bg-background px-4 py-3 text-sm";

function MateriaisProntos() {
  const { user, loading } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);
  const [materials, setMaterials] = useState<CommunityMaterial[]>([]);
  const [videoSrc, setVideoSrc] = useState<Record<string, string>>({});
  const [inviteUrl, setInviteUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Formulário da admin (adicionar/editar)
  const [editing, setEditing] = useState<CommunityMaterial | null>(null);
  const [title, setTitle] = useState("");
  const [product, setProduct] = useState("");
  const [hook, setHook] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [inviteDraft, setInviteDraft] = useState("");

  const load = useCallback(async () => {
    const [materialsResult, settingsResult] = await Promise.all([
      supabase
        .from("community_materials")
        .select("id, title, product, hook, video_path, video_url, created_at")
        .order("created_at", { ascending: false })
        .limit(200),
      supabase.from("community_settings").select("key, value").eq("key", B4YOU_INVITE_KEY),
    ]);
    if (materialsResult.error) {
      setError("Os materiais estão abrindo. Tente recarregar a página daqui a pouco.");
      return;
    }
    setError(null);
    const rows = materialsResult.data ?? [];
    setMaterials(rows);
    const invite = settingsResult.data?.[0]?.value ?? "";
    setInviteUrl(invite);
    setInviteDraft(invite);
    const src: Record<string, string> = {};
    await Promise.all(
      rows.map(async (material) => {
        if (material.video_path) {
          const { data } = await supabase.storage
            .from(MATERIALS_BUCKET)
            .createSignedUrl(material.video_path, 3600);
          if (data?.signedUrl) src[material.id] = data.signedUrl;
        } else if (material.video_url) {
          src[material.id] = material.video_url;
        }
      }),
    );
    setVideoSrc(src);
  }, []);

  useEffect(() => {
    if (!user) return;
    void load();
    void supabase
      .rpc("has_role", { _user_id: user.id, _role: "admin" })
      .then(({ data }) => setIsAdmin(data === true));
  }, [user, load]);

  function resetForm() {
    setEditing(null);
    setTitle("");
    setProduct("");
    setHook("");
    setVideoUrl("");
    setVideoFile(null);
  }

  function startEdit(material: CommunityMaterial) {
    setEditing(material);
    setTitle(material.title);
    setProduct(material.product);
    setHook(material.hook);
    setVideoUrl(material.video_url ?? "");
    setVideoFile(null);
    setNotice(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveMaterial(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setError(null);
    setNotice(null);
    let clean;
    try {
      clean = validateMaterial({
        title,
        product,
        hook,
        videoUrl,
        hasVideoFile: videoFile !== null,
        hasExistingVideo: Boolean(editing?.video_path),
      });
      if (videoFile) validateVideoFile(videoFile);
    } catch (validationError) {
      setError(
        validationError instanceof Error ? validationError.message : "Confira o formulário.",
      );
      return;
    }
    setSaving(true);
    let videoPath = editing?.video_path ?? null;
    if (videoFile) {
      const path = materialFileName(videoFile.name, crypto.randomUUID());
      const { error: uploadError } = await supabase.storage
        .from(MATERIALS_BUCKET)
        .upload(path, videoFile, { contentType: videoFile.type });
      if (uploadError) {
        setSaving(false);
        setError("Não consegui enviar o vídeo agora. Confira a internet e tente de novo.");
        return;
      }
      if (editing?.video_path) {
        await supabase.storage.from(MATERIALS_BUCKET).remove([editing.video_path]);
      }
      videoPath = path;
    }
    const row = {
      title: clean.title,
      product: clean.product,
      hook: clean.hook,
      video_path: videoPath,
      video_url: videoPath ? null : clean.videoUrl,
    };
    const { error: saveError } = editing
      ? await supabase.from("community_materials").update(row).eq("id", editing.id)
      : await supabase.from("community_materials").insert(row);
    setSaving(false);
    if (saveError) {
      setError("Não consegui salvar o material agora. Tente de novo.");
      return;
    }
    resetForm();
    setNotice(editing ? "Material atualizado! 💜" : "Material publicado para as membros! 💜");
    await load();
  }

  async function deleteMaterial(material: CommunityMaterial) {
    if (!window.confirm(`Apagar o material "${material.title}"? As membros não vão mais ver.`))
      return;
    if (material.video_path) {
      await supabase.storage.from(MATERIALS_BUCKET).remove([material.video_path]);
    }
    const { error: deleteError } = await supabase
      .from("community_materials")
      .delete()
      .eq("id", material.id);
    if (deleteError) {
      setError("Não consegui apagar agora. Tente de novo.");
      return;
    }
    if (editing?.id === material.id) resetForm();
    setNotice("Material apagado.");
    await load();
  }

  async function saveInvite(event: FormEvent) {
    event.preventDefault();
    const value = inviteDraft.trim();
    if (value && !isHttpsUrl(value)) {
      setError("O link de indicação precisa começar com https://");
      return;
    }
    const { error: saveError } = await supabase
      .from("community_settings")
      .upsert({ key: B4YOU_INVITE_KEY, value, updated_at: new Date().toISOString() });
    if (saveError) {
      setError("Não consegui salvar o link agora. Tente de novo.");
      return;
    }
    setInviteUrl(value);
    setNotice(value ? "Link de indicação salvo! 💜" : "Link de indicação removido.");
  }

  async function copyHook(material: CommunityMaterial) {
    try {
      await navigator.clipboard.writeText(material.hook);
      setCopiedId(material.id);
      window.setTimeout(() => setCopiedId(null), 2500);
    } catch {
      setError("Não consegui copiar. Segure o texto do gancho e copie manualmente.");
    }
  }

  async function downloadVideo(material: CommunityMaterial) {
    if (material.video_path) {
      const { data } = await supabase.storage
        .from(MATERIALS_BUCKET)
        .createSignedUrl(material.video_path, 3600, { download: `${material.title}.mp4` });
      if (data?.signedUrl) {
        window.open(data.signedUrl, "_blank", "noopener");
        return;
      }
      setError("Não consegui preparar o download agora. Tente de novo.");
      return;
    }
    if (material.video_url) window.open(material.video_url, "_blank", "noopener");
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <section className="border-b border-purple-500/30 bg-gradient-to-b from-purple-950 via-[#2a0a4a] to-background py-16">
        <div className="mx-auto max-w-3xl px-5 text-center">
          <p className={`text-sm font-semibold tracking-widest uppercase ${gold}`}>
            Comunidade Auriluna
          </p>
          <h1 className="font-display mt-3 text-4xl font-bold">
            Materiais <span className={gold}>prontos</span> 🌙
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
            Vídeos prontos e ganchos para você pegar e postar no TikTok, sem começar do zero.
            Material ajuda a criar com constância — ele não garante vendas, e aqui ninguém promete
            ganho fácil.
          </p>
          {!loading && !user && (
            <div className="mt-7">
              <Link
                to="/entrar"
                search={{ redirecionar: "/comunidade/materiais" }}
                className={goldButton}
              >
                Entrar grátis e pegar os materiais
              </Link>
              <p className="mt-3 text-[13px] text-muted-foreground">
                Cadastro gratuito com e-mail. Os vídeos e ganchos abrem depois do cadastro.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="py-14">
        <div className="mx-auto max-w-3xl space-y-10 px-5">
          {!loading && !user && (
            <div className="grid gap-5 md:grid-cols-3">
              {[
                {
                  title: "1. Pegue o vídeo pronto",
                  body: "Baixe o vídeo do produto já prontinho para postar no seu TikTok.",
                },
                {
                  title: "2. Copie o gancho",
                  body: "Cada material vem com o gancho escrito. É só copiar e usar na legenda ou na tela.",
                },
                {
                  title: "3. Poste e aprenda junta",
                  body: "Na comunidade você troca dicas com outras afiliadas e melhora a cada postagem.",
                },
              ].map((step) => (
                <div key={step.title} className="glass rounded-3xl border-purple-500/30 p-6">
                  <h2 className={`font-display font-semibold ${gold}`}>{step.title}</h2>
                  <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
                    {step.body}
                  </p>
                </div>
              ))}
            </div>
          )}

          {error && (
            <p className="glass rounded-2xl border-amber-400/40 p-4 text-[14px]">{error}</p>
          )}
          {notice && (
            <p className="glass rounded-2xl border-purple-500/40 p-4 text-[14px]">{notice}</p>
          )}

          {!loading && user && isAdmin && (
            <div className="glass rounded-3xl border-amber-400/40 p-7">
              <h2 className="font-display text-2xl font-bold">
                {editing ? "Editar material" : "Adicionar material"}{" "}
                <span className={gold}>👑</span>
              </h2>
              <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
                Só você vê este formulário. Preencha o título, o produto, cole o gancho e escolha o
                arquivo do vídeo (MP4, MOV ou WebM, até 200 MB) — ou cole o link do vídeo.
              </p>
              <form onSubmit={(event) => void saveMaterial(event)} className="mt-5 space-y-4">
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Título do material (ex.: Vídeo pronto — sérum facial)"
                  maxLength={140}
                  className={inputClass}
                />
                <input
                  value={product}
                  onChange={(event) => setProduct(event.target.value)}
                  placeholder="Produto (ex.: Sérum facial X)"
                  maxLength={140}
                  className={inputClass}
                />
                <textarea
                  value={hook}
                  onChange={(event) => setHook(event.target.value)}
                  placeholder="Cole aqui o texto do gancho…"
                  maxLength={2000}
                  rows={3}
                  className={inputClass}
                />
                <label className="block text-[14px]">
                  <span className="font-semibold">Arquivo do vídeo</span>
                  <input
                    type="file"
                    accept="video/mp4,video/quicktime,video/webm"
                    onChange={(event) => setVideoFile(event.target.files?.[0] ?? null)}
                    className="mt-2 block w-full text-sm"
                  />
                  {editing?.video_path && !videoFile && (
                    <span className="mt-1 block text-[13px] text-muted-foreground">
                      Este material já tem vídeo. Escolha um arquivo só se quiser trocar.
                    </span>
                  )}
                </label>
                <input
                  value={videoUrl}
                  onChange={(event) => setVideoUrl(event.target.value)}
                  placeholder="…ou cole o link do vídeo (https://…)"
                  className={inputClass}
                />
                <div className="flex flex-wrap gap-3">
                  <button type="submit" disabled={saving} className={smallGoldButton}>
                    {saving ? "Salvando…" : editing ? "Salvar alterações" : "Publicar material"}
                  </button>
                  {editing && (
                    <button type="button" onClick={resetForm} className={ghostButton}>
                      Cancelar edição
                    </button>
                  )}
                </div>
              </form>

              <form
                onSubmit={(event) => void saveInvite(event)}
                className="mt-8 border-t border-border pt-6"
              >
                <h3 className="font-display font-semibold">Seu link de indicação da B4you</h3>
                <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground">
                  Cole aqui o seu link. Ele aparece para as membros como botão para se cadastrarem
                  pelo seu link. Enquanto estiver vazio, o botão fica escondido.
                </p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <input
                    value={inviteDraft}
                    onChange={(event) => setInviteDraft(event.target.value)}
                    placeholder="https://…"
                    className={`${inputClass} min-w-0 flex-1`}
                  />
                  <button type="submit" className={smallGoldButton}>
                    Salvar link
                  </button>
                </div>
              </form>
            </div>
          )}

          <CommunityWhatsAppCard />

          {!loading && user && inviteUrl && isHttpsUrl(inviteUrl) && (
            <div className="glass glow rounded-3xl border-purple-500/40 p-7 text-center">
              <h2 className="font-display text-2xl font-bold">
                Ainda não é afiliada? <span className={gold}>Comece por aqui</span>
              </h2>
              <p className="mx-auto mt-3 max-w-lg text-[14.5px] leading-relaxed text-muted-foreground">
                Cadastre-se pelo link da Tereza, escolha os produtos e use os materiais prontos
                daqui para postar. Sem promessa de ganho: resultado vem de constância e aprendizado.
              </p>
              <a
                href={inviteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`${goldButton} mt-6`}
              >
                Quero me cadastrar pelo link da Tereza
              </a>
            </div>
          )}

          {!loading && user && (
            <div>
              <h2 className="font-display text-2xl font-bold">Pegue e poste</h2>
              <div className="mt-6 space-y-6">
                {materials.map((material) => (
                  <article key={material.id} className="glass rounded-3xl border-purple-500/30 p-7">
                    {material.product && (
                      <p className={`text-[12px] font-semibold tracking-wide uppercase ${gold}`}>
                        {material.product}
                      </p>
                    )}
                    <h3 className="font-display mt-1 text-xl font-bold">{material.title}</h3>
                    {videoSrc[material.id] ? (
                      <video
                        src={videoSrc[material.id]}
                        controls
                        playsInline
                        preload="metadata"
                        className="mx-auto mt-4 max-h-[520px] w-full rounded-2xl bg-black object-contain"
                      />
                    ) : (
                      <p className="mt-4 text-[14px] text-muted-foreground">
                        Vídeo carregando… se não abrir, recarregue a página.
                      </p>
                    )}
                    <div className="mt-5 rounded-2xl border border-border p-4">
                      <p className={`text-[12px] font-semibold tracking-wide uppercase ${gold}`}>
                        Gancho
                      </p>
                      <p className="mt-2 text-[15px] leading-relaxed whitespace-pre-line">
                        {material.hook}
                      </p>
                    </div>
                    <div className="mt-5 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => void copyHook(material)}
                        className={smallGoldButton}
                      >
                        {copiedId === material.id ? "Gancho copiado! ✓" : "Copiar gancho"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void downloadVideo(material)}
                        className={ghostButton}
                      >
                        Baixar vídeo
                      </button>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEdit(material)}
                            className={ghostButton}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteMaterial(material)}
                            className={ghostButton}
                          >
                            Apagar
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                ))}
                {!error && materials.length === 0 && (
                  <p className="text-[14px] leading-relaxed text-muted-foreground">
                    Os primeiros materiais estão chegando. Volte daqui a pouco — e enquanto isso,
                    passa no{" "}
                    <Link to="/comunidade" className={`font-semibold ${gold}`}>
                      mural da comunidade
                    </Link>{" "}
                    para pegar as dicas de postagem. 💜
                  </p>
                )}
              </div>
            </div>
          )}

          <p className="text-center text-[14px] text-muted-foreground">
            <Link to="/comunidade" className={`font-semibold ${gold}`}>
              ← Voltar para a Comunidade Auriluna
            </Link>
          </p>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
