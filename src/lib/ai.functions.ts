import { createServerFn } from "@tanstack/react-start";
import { requireAuthenticatedUser } from "@/lib/authenticated-server.middleware";
import { pausedAiMessage } from "@/lib/ai-control.server";
import { reserveAiCredits } from "@/lib/access.server";
import { AI_CREDIT_COSTS } from "@/lib/ai-credits";
import {
  AI_NOT_CONFIGURED_MESSAGE,
  VIDEO_SPEECH_UNAVAILABLE_MESSAGE,
  geminiApiKey,
  geminiGenerateContent,
  geminiGroundingSources,
  geminiImageModel,
  geminiResponseImage,
  geminiResponseText,
  geminiTextModel,
  parseImageDataUrl,
} from "@/lib/gemini.server";

type TextoInput = { sistema: string; pedido: string };

function validarTexto(data: unknown): TextoInput {
  const d = data as Partial<TextoInput>;
  if (!d || typeof d.pedido !== "string" || d.pedido.trim().length < 3) {
    throw new Error("Descreva melhor o que você quer gerar.");
  }
  return {
    sistema: typeof d.sistema === "string" ? d.sistema.slice(0, 4000) : "",
    pedido: d.pedido.slice(0, 6000),
  };
}

/** Gera texto (roteiros, análises, prompts) com a IA integrada. */
export const gerarTexto = createServerFn({ method: "POST" })
  .middleware([requireAuthenticatedUser])
  .inputValidator(validarTexto)
  .handler(async ({ data, context }) => {
    const paused = await pausedAiMessage();
    if (paused) return { texto: "", erro: paused };
    const key = geminiApiKey();
    if (!key) return { texto: "", erro: AI_NOT_CONFIGURED_MESSAGE };
    const reservation = await reserveAiCredits(context.userId, AI_CREDIT_COSTS.text);
    if (!reservation.ok) return { texto: "", erro: reservation.erro };

    const result = await geminiGenerateContent({
      model: geminiTextModel(),
      apiKey: key,
      body: {
        systemInstruction: {
          parts: [
            {
              text:
                (data.sistema || "Você é especialista em conteúdo que vende nas redes sociais.") +
                " Responda em português do Brasil, direto ao ponto, com títulos curtos e sem asteriscos.",
            },
          ],
        },
        contents: [{ role: "user", parts: [{ text: data.pedido }] }],
      },
    });
    if (!result.ok) return { texto: "", erro: result.erro };

    const texto = geminiResponseText(result.json);
    if (!texto)
      return { texto: "", erro: "A inteligência artificial devolveu uma resposta vazia." };
    return { texto };
  });

const MODOS_ESTUDIO = [
  "roupa",
  "profissional",
  "tres-d",
  "personagem",
  "produto",
  "restauracao",
] as const;

type ModoEstudio = (typeof MODOS_ESTUDIO)[number];
type EstudioInput = {
  modo: ModoEstudio;
  imagem: string;
  referencia?: string | undefined;
  instrucao: string;
};

function validarImagemEstudio(data: unknown): EstudioInput {
  const d = data as Partial<EstudioInput>;
  if (!d || typeof d.imagem !== "string" || !d.imagem.startsWith("data:image/")) {
    throw new Error("Envie a imagem principal para começar.");
  }
  if (d.imagem.length > 9_000_000) throw new Error("A imagem está muito grande. Use uma menor.");
  const modo = MODOS_ESTUDIO.includes(d.modo as ModoEstudio) ? (d.modo as ModoEstudio) : "roupa";
  const referencia =
    typeof d.referencia === "string" && d.referencia.startsWith("data:image/")
      ? d.referencia
      : undefined;
  if (referencia && referencia.length > 9_000_000) {
    throw new Error("A imagem de referência está muito grande. Use uma menor.");
  }
  return {
    modo,
    imagem: d.imagem,
    referencia,
    instrucao: typeof d.instrucao === "string" ? d.instrucao.slice(0, 1200) : "",
  };
}

function criarPromptEstudio(data: EstudioInput) {
  const complemento = data.instrucao.trim()
    ? `Ajuste solicitado pela pessoa: ${data.instrucao.trim()}.`
    : "";
  const prompts: Record<ModoEstudio, string> = {
    roupa: data.referencia
      ? "Faça uma prova virtual. A primeira imagem mostra a pessoa e a segunda mostra a roupa. Vista a pessoa com a peça da referência, preservando exatamente rosto, corpo, pele, cabelo, pose e cenário. Reproduza tecido, cor e detalhes da peça com caimento, dobras e sombras realistas."
      : "Faça uma prova virtual na pessoa da imagem, trocando apenas a roupa conforme a descrição. Preserve exatamente rosto, corpo, pele, cabelo, pose e cenário. Crie caimento, dobras e sombras realistas.",
    profissional:
      "Transforme a imagem principal em um ensaio fotográfico profissional de alta qualidade. Preserve exatamente a identidade, os traços do rosto e a aparência real da pessoa ou objeto. Melhore enquadramento, iluminação de estúdio, nitidez, equilíbrio de cor e acabamento editorial, sem parecer artificial.",
    "tres-d":
      "Transforme a imagem principal em uma arte 3D premium, rica em volume, profundidade, materiais, reflexos e iluminação cinematográfica. Preserve a identidade visual, cores e elementos reconhecíveis do original. O resultado deve parecer uma renderização 3D profissional e detalhada.",
    personagem: data.referencia
      ? "Transforme a pessoa ou objeto da primeira imagem no personagem mostrado na segunda imagem. Preserve o rosto, a identidade, a pose e a composição principal da primeira imagem, aplicando com fidelidade o figurino, cabelo, acessórios e estilo visual da referência."
      : "Transforme a pessoa da imagem no personagem descrito. Preserve o rosto, a identidade, a pose e a composição principal, mudando figurino, cabelo, acessórios e atmosfera para representar o personagem com qualidade profissional.",
    produto: data.referencia
      ? "Crie uma fotografia publicitária profissional do produto da primeira imagem, usando a segunda imagem como referência de cenário ou estilo. Preserve rigorosamente o formato, a marca, o rótulo, as cores e os detalhes reais do produto. Use iluminação comercial e composição pronta para redes sociais."
      : "Crie uma fotografia publicitária profissional do produto da imagem. Remova distrações e valorize o produto com iluminação comercial, cenário elegante e composição pronta para redes sociais. Preserve rigorosamente formato, marca, rótulo, cores e detalhes reais.",
    restauracao:
      "Restaure cuidadosamente a imagem antiga ou danificada. Remova riscos, manchas, ruído, desbotamento, rasgos e áreas deterioradas; recupere nitidez, contraste e detalhes naturais. Preserve rostos, identidade, roupas, objetos e composição histórica. Não invente elementos nem altere as pessoas.",
  };
  return `${prompts[data.modo]} ${complemento}`.trim();
}

/** Estúdio visual: transforma uma ou duas imagens conforme a ferramenta escolhida. */
export const gerarImagemEstudio = createServerFn({ method: "POST" })
  .middleware([requireAuthenticatedUser])
  .inputValidator(validarImagemEstudio)
  .handler(async ({ data, context }) => {
    const paused = await pausedAiMessage();
    if (paused) throw new Error(paused);
    const key = geminiApiKey();
    if (!key) throw new Error(AI_NOT_CONFIGURED_MESSAGE);
    const principal = parseImageDataUrl(data.imagem);
    if (!principal) throw new Error("Envie a imagem principal para começar.");
    const referencia = data.referencia ? parseImageDataUrl(data.referencia) : null;
    if (data.referencia && !referencia) {
      throw new Error("A imagem de referência está em um formato não suportado.");
    }
    const reservation = await reserveAiCredits(context.userId, AI_CREDIT_COSTS.image);
    if (!reservation.ok) throw new Error(reservation.erro ?? "Acesso não liberado.");

    const parts: unknown[] = [{ text: criarPromptEstudio(data) }, { inlineData: principal }];
    if (referencia) parts.push({ inlineData: referencia });

    const result = await geminiGenerateContent({
      model: geminiImageModel(),
      apiKey: key,
      body: {
        contents: [{ role: "user", parts }],
        generationConfig: { responseModalities: ["IMAGE", "TEXT"] },
      },
    });
    if (!result.ok) throw new Error(result.erro);

    const imagem = geminiResponseImage(result.json);
    if (!imagem) throw new Error("Não foi possível criar a imagem. Tente outra foto ou descrição.");
    return { imagem: `data:${imagem.mimeType};base64,${imagem.data}` };
  });

type CriativoInput = { produto: string; rede: string; formato: string; conceito: string };

export const gerarImagemCriativo = createServerFn({ method: "POST" })
  .middleware([requireAuthenticatedUser])
  .inputValidator((data: unknown) => {
    const d = data as Partial<CriativoInput>;
    if (!d || typeof d.produto !== "string" || d.produto.trim().length < 2) {
      throw new Error("Digite o produto ou serviço do criativo.");
    }
    return {
      produto: d.produto.slice(0, 300),
      rede: typeof d.rede === "string" ? d.rede.slice(0, 50) : "Instagram",
      formato: typeof d.formato === "string" ? d.formato.slice(0, 80) : "Feed vertical",
      conceito: typeof d.conceito === "string" ? d.conceito.slice(0, 1000) : "",
    };
  })
  .handler(async ({ data, context }) => {
    const paused = await pausedAiMessage();
    if (paused) throw new Error(paused);
    const key = geminiApiKey();
    if (!key) throw new Error(AI_NOT_CONFIGURED_MESSAGE);
    const reservation = await reserveAiCredits(context.userId, AI_CREDIT_COSTS.image);
    if (!reservation.ok) throw new Error(reservation.erro ?? "Acesso não liberado.");
    const result = await geminiGenerateContent({
      model: geminiImageModel(),
      apiKey: key,
      body: {
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Crie uma imagem publicitária profissional para ${data.rede}, formato ${data.formato}, divulgando ${data.produto}. ${data.conceito}. Sem logotipos inventados e sem textos ilegíveis. Composição pronta para redes sociais.`,
              },
            ],
          },
        ],
        generationConfig: { responseModalities: ["IMAGE", "TEXT"] },
      },
    });
    if (!result.ok) throw new Error(result.erro);
    const imagem = geminiResponseImage(result.json);
    if (!imagem) throw new Error("Não foi possível criar a imagem do criativo.");
    return { imagem: `data:${imagem.mimeType};base64,${imagem.data}` };
  });

type PesquisaInput = { termo: string; plataforma: string };

export const pesquisarMercado = createServerFn({ method: "POST" })
  .middleware([requireAuthenticatedUser])
  .inputValidator((data: unknown) => {
    const d = data as Partial<PesquisaInput>;
    if (!d || typeof d.termo !== "string" || d.termo.trim().length < 2) {
      throw new Error("Digite um produto, serviço ou nicho para pesquisar.");
    }
    const plataforma = ["TikTok", "Instagram", "YouTube", "Todas"].includes(String(d.plataforma))
      ? String(d.plataforma)
      : "Todas";
    return { termo: d.termo.slice(0, 300), plataforma };
  })
  .handler(async ({ data, context }) => {
    const paused = await pausedAiMessage();
    if (paused) throw new Error(paused);
    const key = geminiApiKey();
    if (!key) throw new Error(AI_NOT_CONFIGURED_MESSAGE);
    const reservation = await reserveAiCredits(context.userId, AI_CREDIT_COSTS.marketResearch);
    if (!reservation.ok) throw new Error(reservation.erro ?? "Acesso não liberado.");
    const result = await geminiGenerateContent({
      model: geminiTextModel(),
      apiKey: key,
      body: {
        systemInstruction: {
          parts: [
            {
              text: "Pesquise dados públicos recentes de social commerce usando a busca. Responda em português do Brasil. Diferencie fatos, sinais públicos e estimativas. Nunca invente faturamento. Inclua ao final as URLs das fontes consultadas.",
            },
          ],
        },
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Pesquise ${data.termo} em ${data.plataforma === "Todas" ? "TikTok, Instagram e YouTube" : data.plataforma}. Mostre: produtos ou ofertas em alta, sinais de vendas/faturamento disponíveis publicamente, criadores ou canais que mais se destacam, formatos de conteúdo vencedores e oportunidades práticas. Seja objetivo.`,
              },
            ],
          },
        ],
        tools: [{ google_search: {} }],
      },
    });
    if (!result.ok) throw new Error(result.erro);
    let texto = geminiResponseText(result.json);
    if (!texto) throw new Error("A pesquisa não encontrou informações suficientes.");
    const fontes = geminiGroundingSources(result.json).filter((url) => !texto.includes(url));
    if (fontes.length) texto += `\n\nFontes consultadas:\n${fontes.join("\n")}`;
    return { texto };
  });

type VideoInput = { pedido: string; duracao: string; formato: string; imagem?: string | undefined };

function validarVideo(data: unknown): VideoInput {
  const d = data as Partial<VideoInput>;
  if (!d || typeof d.pedido !== "string" || d.pedido.trim().length < 10) {
    throw new Error("Descreva a cena do vídeo com mais detalhes.");
  }
  const duracao = ["5s", "6s", "8s", "10s"].includes(String(d.duracao)) ? String(d.duracao) : "8s";
  const formato = d.formato === "16:9" ? "16:9" : "9:16";
  const imagem =
    typeof d.imagem === "string" && d.imagem.startsWith("data:image/") ? d.imagem : undefined;
  if (imagem && imagem.length > 9_000_000)
    throw new Error("A foto está muito grande. Use uma menor.");
  return { pedido: d.pedido.slice(0, 3000), duracao, formato, imagem };
}

/** Cria o pedido de vídeo com IA e devolve o número do pedido. */
export const criarVideo = createServerFn({ method: "POST" })
  .middleware([requireAuthenticatedUser])
  .inputValidator(validarVideo)
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    // Sem o gateway do Lovable não há provedor de vídeo com fala ligado:
    // avisa antes de reservar créditos para não cobrar por nada.
    void data;
    void context;
    throw new Error(VIDEO_SPEECH_UNAVAILABLE_MESSAGE);
  });

/** Consulta o pedido de vídeo; quando pronto, devolve o vídeo. */
export const consultarVideo = createServerFn({ method: "POST" })
  .middleware([requireAuthenticatedUser])
  .inputValidator((data: unknown) => {
    const d = data as { id?: string };
    if (!d || typeof d.id !== "string" || !d.id) throw new Error("Pedido de vídeo inválido.");
    return { id: d.id };
  })
  .handler(
    async ({ data }): Promise<{ pronto: boolean; progresso: number; video: string | null }> => {
      void data;
      throw new Error(VIDEO_SPEECH_UNAVAILABLE_MESSAGE);
    },
  );
