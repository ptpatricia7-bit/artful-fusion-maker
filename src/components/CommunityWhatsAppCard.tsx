import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { WHATSAPP_GROUP_KEY, isWhatsAppGroupUrl } from "@/lib/comunidade";

// Cartão do grupo de WhatsApp da Comunidade Auriluna.
// Só aparece para membro logada: o link fica em community_settings
// (RLS de leitura só para autenticadas), fora do código e da prévia pública.
export function CommunityWhatsAppCard() {
  const { user, loading } = useAuth();
  const [groupUrl, setGroupUrl] = useState("");

  useEffect(() => {
    if (!user) return;
    void supabase
      .from("community_settings")
      .select("value")
      .eq("key", WHATSAPP_GROUP_KEY)
      .maybeSingle()
      .then(({ data }) => setGroupUrl(data?.value ?? ""));
  }, [user]);

  if (loading || !user || !isWhatsAppGroupUrl(groupUrl)) return null;

  return (
    <div className="glass glow rounded-3xl border-emerald-400/40 p-7 text-center">
      <h2 className="font-display text-2xl font-bold">
        Grupo da comunidade no <span className="text-emerald-300">WhatsApp</span> 💬
      </h2>
      <p className="mx-auto mt-3 max-w-lg text-[14.5px] leading-relaxed text-muted-foreground">
        Para ficar mais perto: dicas, dúvidas e conversa com as outras membros no dia a dia, direto
        no seu celular. Entra lá e se apresenta para a turma!
      </p>
      <a
        href={groupUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-6 inline-block rounded-full bg-gradient-to-r from-emerald-400 to-green-600 px-7 py-3.5 text-sm font-bold text-white shadow-[0_0_24px_rgba(52,211,153,0.35)]"
      >
        Entrar no grupo do WhatsApp 💬
      </a>
    </div>
  );
}
