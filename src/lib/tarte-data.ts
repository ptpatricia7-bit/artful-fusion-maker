export type Produto = {
  id: string;
  nome: string;
  nicho: string;
  faturamento: number;
  vendas: number;
  crescimento: number;
  preco: number;
  comissao: number;
  criadores: number;
  tendencia: "explodindo" | "subindo" | "estavel";
};

export const produtos: Produto[] = [
  { id: "p1", nome: "Sérum Facial Vitamina C 30ml", nicho: "Beleza", faturamento: 1284000, vendas: 42800, crescimento: 312, preco: 39.9, comissao: 22, criadores: 184, tendencia: "explodindo" },
  { id: "p2", nome: "Mini Massageador Muscular", nicho: "Saúde", faturamento: 986500, vendas: 21300, crescimento: 178, preco: 89.9, comissao: 18, criadores: 96, tendencia: "explodindo" },
  { id: "p3", nome: "Batom Líquido Longa Duração", nicho: "Beleza", faturamento: 742300, vendas: 61200, crescimento: 84, preco: 19.9, comissao: 25, criadores: 240, tendencia: "subindo" },
  { id: "p4", nome: "Organizador de Geladeira 6 Peças", nicho: "Casa", faturamento: 615700, vendas: 18400, crescimento: 143, preco: 54.9, comissao: 15, criadores: 71, tendencia: "subindo" },
  { id: "p5", nome: "Fone Bluetooth Esportivo", nicho: "Eletrônicos", faturamento: 588200, vendas: 9700, crescimento: 41, preco: 119.9, comissao: 12, criadores: 63, tendencia: "estavel" },
  { id: "p6", nome: "Escova Secadora 3 em 1", nicho: "Beleza", faturamento: 512900, vendas: 7100, crescimento: 96, preco: 149.9, comissao: 17, criadores: 58, tendencia: "subindo" },
  { id: "p7", nome: "Creatina Monohidratada 300g", nicho: "Suplementos", faturamento: 498100, vendas: 8300, crescimento: 205, preco: 79.9, comissao: 20, criadores: 112, tendencia: "explodindo" },
  { id: "p8", nome: "Perfume Importado Inspirado 55ml", nicho: "Perfumaria", faturamento: 451800, vendas: 12600, crescimento: 67, preco: 44.9, comissao: 24, criadores: 149, tendencia: "subindo" },
  { id: "p9", nome: "Luminária de Mesa Recarregável", nicho: "Casa", faturamento: 387400, vendas: 6800, crescimento: 22, preco: 69.9, comissao: 14, criadores: 34, tendencia: "estavel" },
  { id: "p10", nome: "Kit Cílios Magnéticos", nicho: "Beleza", faturamento: 364200, vendas: 15200, crescimento: 121, preco: 29.9, comissao: 26, criadores: 128, tendencia: "subindo" },
  { id: "p11", nome: "Air Fryer Compacta 3L", nicho: "Casa", faturamento: 341000, vendas: 2900, crescimento: 58, preco: 249.9, comissao: 10, criadores: 27, tendencia: "estavel" },
  { id: "p12", nome: "Gel Fixador de Sobrancelha", nicho: "Beleza", faturamento: 298600, vendas: 24100, crescimento: 264, preco: 14.9, comissao: 28, criadores: 203, tendencia: "explodindo" },
];

export const nichos = ["Todos", "Beleza", "Casa", "Saúde", "Eletrônicos", "Suplementos", "Perfumaria"];
export const periodos = ["24 horas", "7 dias", "30 dias", "90 dias"];

export type VideoViral = {
  id: string;
  criador: string;
  views: string;
  produto: string;
  gancho: string;
  engajamento: string;
};

export const videosVirais: VideoViral[] = [
  { id: "v1", criador: "@chiara.sbardellati", views: "69.8M", produto: "Sérum Facial Vitamina C", gancho: "Ninguém acredita que isso custa R$ 39", engajamento: "12.4%" },
  { id: "v2", criador: "@davidlin49597c7x", views: "40.5M", produto: "Mini Massageador Muscular", gancho: "Testei por 7 dias e olha o resultado", engajamento: "9.8%" },
  { id: "v3", criador: "@denineumann", views: "40.4M", produto: "Batom Líquido Longa Duração", gancho: "Passei e fui almoçar sem retocar", engajamento: "11.1%" },
  { id: "v4", criador: "@fer98sp", views: "38.2M", produto: "Organizador de Geladeira", gancho: "Minha geladeira mudou em 3 minutos", engajamento: "8.6%" },
  { id: "v5", criador: "@brandonlow", views: "37.8M", produto: "Creatina Monohidratada", gancho: "O erro que todo mundo comete tomando isso", engajamento: "10.2%" },
  { id: "v6", criador: "@tanicha_rose", views: "37.6M", produto: "Escova Secadora 3 em 1", gancho: "Salão em casa em 6 minutos", engajamento: "13.5%" },
  { id: "v7", criador: "@camhuetlifts", views: "34.1M", produto: "Fone Bluetooth Esportivo", gancho: "Não cai nem correndo 10km", engajamento: "7.4%" },
  { id: "v8", criador: "@thinhairgirl", views: "32.8M", produto: "Kit Cílios Magnéticos", gancho: "Sem cola, sem drama, 20 segundos", engajamento: "14.2%" },
  { id: "v9", criador: "@cjandsam1", views: "31.1M", produto: "Gel Fixador de Sobrancelha", gancho: "R$ 14 que mudou meu rosto", engajamento: "15.0%" },
];

export type Criador = {
  nome: string;
  seguidores: string;
  faturamento: number;
  nicho: string;
  videos: number;
};

export const criadores: Criador[] = [
  { nome: "@lauramakeup", seguidores: "1.2M", faturamento: 412000, nicho: "Beleza", videos: 184 },
  { nome: "@casadaju", seguidores: "870K", faturamento: 318500, nicho: "Casa", videos: 142 },
  { nome: "@treinodoraul", seguidores: "640K", faturamento: 286300, nicho: "Suplementos", videos: 121 },
  { nome: "@achadosdapaty", seguidores: "1.9M", faturamento: 264900, nicho: "Variedades", videos: 260 },
  { nome: "@perfumesdobru", seguidores: "410K", faturamento: 198700, nicho: "Perfumaria", videos: 98 },
  { nome: "@tech.dolucas", seguidores: "530K", faturamento: 154200, nicho: "Eletrônicos", videos: 76 },
];

const beneficios = [
  "Pesquisa de produtos e criadores com fontes públicas",
  "Roteiros de vídeos e lives com IA",
  "Estúdio de conteúdo, imagens e vídeos com IA",
  "80 créditos de IA por mês para usar nas ferramentas",
  "Cofre de prompts e geradores extras",
  "Acesso pelo período do plano contratado",
];

export const planos = [
  { nome: "Mensal", preco: "R$ 37", ciclo: "/mês", destaque: false, checkout: "https://pay.cakto.com.br/4ymqp6g_1325875", resumo: "Para conhecer a plataforma e testar sua rotina de conteúdo.", itens: beneficios },
  { nome: "Trimestral", preco: "R$ 97", ciclo: "/3 meses", destaque: true, checkout: "https://pay.cakto.com.br/azdrhsv_1338960", resumo: "Equivale a cerca de R$ 32,33/mês, com tempo para testar e ajustar.", itens: beneficios },
];

export const faq = [
  {
    q: "O que exatamente é a Auriluna?",
    a: "É uma plataforma para pesquisar produtos e criadores em fontes públicas e criar roteiros, vídeos, imagens e criativos com IA para redes sociais.",
  },
  {
    q: "De onde vêm as informações de produtos?",
    a: "A pesquisa é feita sob demanda em fontes públicas do TikTok, Instagram e YouTube. Quando um faturamento não tem comprovação pública, ele deve ser tratado como estimativa, não como número garantido.",
  },
  {
    q: "Serve pra quem ainda não vende nada?",
    a: "Sim. Você pode usar a pesquisa para escolher o que testar e os roteiros para começar a postar. A plataforma ajuda na decisão e na criação, mas não garante vendas.",
  },
  {
    q: "Quantos créditos de IA eu recebo?",
    a: "São 80 créditos por mês. Texto usa 1 crédito, pesquisa de mercado usa 3, imagem usa 5 e áudio usa 2. Vídeos usam mais créditos conforme duração e qualidade, e o limite renova no mês seguinte.",
  },
  {
    q: "Como recebo o acesso depois de pagar?",
    a: "Crie sua conta na Auriluna com o mesmo e-mail usado na compra. Depois de entrar, o sistema procura o pagamento aprovado e libera o acesso automaticamente.",
  },
  {
    q: "A assinatura tem garantia e posso cancelar?",
    a: "Sim. A assinatura da Auriluna tem garantia de 7 dias e renova automaticamente no fim de cada período até você cancelar. No checkout da Cakto, o total é R$ 37,99 no plano mensal e R$ 97,99 no trimestral, incluindo taxa de serviço de R$ 0,99.",
  },
  {
    q: "Quem responde pela garantia dos produtos indicados?",
    a: "Eu apenas indico esses produtos como afiliada. A garantia e o reembolso são responsabilidade da empresa ou plataforma onde você faz a compra, conforme as condições dela. Confira essas condições antes de comprar.",
  },
];

export const brl = (v: number) =>
  v >= 1000000
    ? `R$ ${(v / 1000000).toFixed(1).replace(".", ",")}M`
    : v >= 1000
      ? `R$ ${Math.round(v / 1000)}K`
      : `R$ ${v.toFixed(2).replace(".", ",")}`;
