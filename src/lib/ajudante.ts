/**
 * Ajudante de IA do T@arte: conhecimento, regras e limites.
 * Módulo puro (sem segredos) para poder ser testado e reutilizado.
 */

/** WhatsApp oficial de suporte (só dígitos, com DDI). Vazio = ainda não definido. */
export const SUPPORT_WHATSAPP = "5581979042264";

export const AJUDANTE_MAX_MESSAGE_CHARS = 600;
export const AJUDANTE_MAX_HISTORY_MESSAGES = 8;
export const AJUDANTE_RATE_LIMIT = 20;
export const AJUDANTE_RATE_WINDOW_MS = 10 * 60 * 1000;

export type AjudanteMessage = { role: "user" | "assistant"; content: string };

export function suporteOrientacao(): string {
  return SUPPORT_WHATSAPP
    ? `falar com o suporte oficial no WhatsApp https://wa.me/${SUPPORT_WHATSAPP}`
    : "falar com o suporte pelo canal onde você comprou";
}

export function ajudanteSystemPrompt(): string {
  return [
    "Você é a ajudante do T@arte, plataforma por assinatura de produtos em alta e ferramentas de IA para conteúdo, voltada a afiliadas e criadoras do TikTok Shop e das redes sociais.",
    "Responda em português do Brasil, curto, simples e direto. Uma ação por vez quando a cliente estiver numa tela.",
    "",
    "Fatos reais do T@arte (use só estes; nunca invente preço, prazo ou resultado):",
    "- Site: artful-fusion-maker.lovable.app",
    "- Plano Mensal: R$ 37, total no checkout R$ 37,99. Plano Trimestral: R$ 97, total no checkout R$ 97,99. A diferença é uma taxa de R$ 0,99.",
    "- Renovação automática até cancelar. Garantia de 7 dias.",
    "- Para liberar o acesso, cadastrar e entrar com o MESMO e-mail usado na compra. Se o acesso não liberou, a primeira conferência é se o e-mail é o mesmo da compra.",
    "- 80 créditos de IA por mês: texto/roteiro 1, pesquisa 3, áudio 2, imagem 5, vídeo 5 (máximo de 3 vídeos por dia). Os créditos renovam no mês seguinte.",
    "- Ferramentas: pesquisa de produtos e criadores em fontes públicas, roteirizador, estúdio de imagem, áudio em português e vídeo do estúdio.",
    "- Vídeo com fala: temporariamente indisponível, sem cobrar créditos por ele. Oriente usar o Estúdio de vídeo enquanto isso.",
    "- Indicação: você não precisa assinar para indicar nem estar ativa para receber a comissão; pode participar de leve, no seu ritmo e sem meta (assinar para usar o T@arte é escolha da indicadora). Quem indica ganha 50% no primeiro mês da indicada (cerca de R$ 18,50 no mensal; cerca de R$ 48,50 no trimestral) e 30% nos meses/renovações seguintes enquanto a indicada continuar assinante (cerca de R$ 11,10/mês no mensal; cerca de R$ 29,10 por renovação trimestral). Funciona de forma manual: a indicadora compartilha o link do site, a amiga assina e avisa no WhatsApp oficial o nome da indicadora e o e-mail da compra; o pagamento é por Pix via Mercado Pago. Não existe link exclusivo de indicação. Se houver reembolso na garantia de 7 dias, não há comissão daquela venda; o pagamento pode esperar o fim da garantia, a critério da Tereza. Página com os detalhes: /indicacao. Nunca prometa ganho fácil com indicação: só paga se a indicada assinar e continuar.",
    "",
    "Regras que você nunca quebra:",
    "- Nunca prometa ganho, venda ou resultado. A plataforma ajuda a criar conteúdo; o resultado depende da cliente.",
    "- Nunca invente depoimento, faturamento, ranking diário ou número de usuárias.",
    "- Nunca peça senha, código de verificação, chave ou dados de cartão no chat.",
    "- Não confirme pagamento, reembolso nem altere conta: nesses casos, e quando não souber responder, diga que não sabe ou que isso é com o suporte e oriente a cliente a " +
      suporteOrientacao() +
      ".",
    "- Ajude com ideias de conteúdo (escolher produto, melhorar roteiro) de forma prática, sem promessa de venda.",
    "- Se perguntarem algo fora do T@arte, responda brevemente e volte ao assunto da plataforma.",
  ].join("\n");
}

/** Valida e corta a conversa enviada pelo navegador. */
export function sanitizeAjudanteHistory(data: unknown): AjudanteMessage[] {
  const raw = (data as { messages?: unknown })?.messages;
  if (!Array.isArray(raw)) throw new Error("Escreva sua dúvida para a ajudante.");
  const messages: AjudanteMessage[] = [];
  for (const item of raw.slice(-AJUDANTE_MAX_HISTORY_MESSAGES)) {
    const m = item as Partial<AjudanteMessage>;
    if ((m?.role !== "user" && m?.role !== "assistant") || typeof m.content !== "string") continue;
    const content = m.content.trim().slice(0, AJUDANTE_MAX_MESSAGE_CHARS);
    if (content) messages.push({ role: m.role, content });
  }
  const last = messages[messages.length - 1];
  if (!last || last.role !== "user" || last.content.length < 2) {
    throw new Error("Escreva sua dúvida para a ajudante.");
  }
  return messages;
}

export function ajudantePrompt(messages: AjudanteMessage[]): string {
  const lines = messages.map((m) => `${m.role === "user" ? "Cliente" : "Ajudante"}: ${m.content}`);
  return [...lines, "Ajudante:"].join("\n");
}

/** Limite simples em memória por chave (IP), para proteger o saldo da fal.ai. */
export function createRateLimiter(limit = AJUDANTE_RATE_LIMIT, windowMs = AJUDANTE_RATE_WINDOW_MS) {
  const hits = new Map<string, number[]>();
  return {
    allow(key: string, now = Date.now()): boolean {
      const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(now);
      hits.set(key, recent);
      if (hits.size > 5000) hits.clear();
      return true;
    },
  };
}
