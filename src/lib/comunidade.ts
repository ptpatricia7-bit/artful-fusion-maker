// Comunidade Auriluna — entrada gratuita, ferramenta paga dentro.
// Sem promessa de ganho; a IA continua só para assinantes com créditos.

export type CommunityPost = {
  id: string;
  author_name: string;
  title: string;
  body: string;
  created_at: string;
};

export type CommunityComment = {
  id: string;
  post_id: string;
  user_id: string;
  author_name: string;
  body: string;
  created_at: string;
};

export const MAX_COMMENT_LENGTH = 1000;

// Link do grupo de WhatsApp da comunidade: fica em community_settings
// (leitura só para membros logadas, via RLS), nunca no código nem para
// visitante deslogada, para o grupo não virar alvo de spam.
export const WHATSAPP_GROUP_KEY = "whatsapp_group_url";

export function isWhatsAppGroupUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && url.hostname === "chat.whatsapp.com";
  } catch {
    return false;
  }
}

export function validateComment(body: string): string {
  const text = body.trim();
  if (!text) throw new Error("Escreva um comentário antes de enviar.");
  if (text.length > MAX_COMMENT_LENGTH)
    throw new Error(`Comentário muito longo (máximo ${MAX_COMMENT_LENGTH} caracteres).`);
  return text;
}

// Quem pode apagar um comentário: a própria autora ou a admin (moderação).
// A RLS de community_comments impõe a mesma regra no banco.
export function canDeleteComment(
  comment: Pick<CommunityComment, "user_id">,
  userId: string | null | undefined,
  isAdmin: boolean,
): boolean {
  if (!userId) return false;
  return isAdmin || comment.user_id === userId;
}

export function displayNameFor(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}): string {
  const name = user.user_metadata?.["display_name"];
  if (typeof name === "string" && name.trim()) return name.trim().slice(0, 80);
  return (user.email?.split("@")[0] ?? "Membro").slice(0, 80);
}

// Dicas de boas-vindas mostradas para quem ainda não entrou (prévia pública).
// O mural completo, com comentários, é para membros cadastradas (grátis).
export const COMMUNITY_PREVIEW_TIPS = [
  {
    title: "Poste mesmo sem aparecer",
    body: "Mostre o produto na mão, fale o benefício principal em uma frase e termine com uma pergunta para o povo comentar.",
  },
  {
    title: "Arrume seu perfil em 10 minutos",
    body: "Foto clara, nome fácil de lembrar e bio que diz o que você faz e para quem. Perfil arrumado passa confiança.",
  },
  {
    title: "Uma ideia de vídeo por dia",
    body: "Constância vale mais que perfeição: um vídeo curtinho por dia ensina o algoritmo — e você mesma.",
  },
] as const;

export const AURILUNA_PLANS = [
  { name: "Mensal", price: "R$ 37", checkoutTotal: "R$ 37,99 no checkout" },
  { name: "Trimestral", price: "R$ 97", checkoutTotal: "R$ 97,99 no checkout" },
] as const;
