import { SEO_PAGINA_CONTRATOS_PUBLICADA } from '@/lib/seo/flags'

export const SITE_ORIGIN = 'https://marple.com.br'
export const SITE_NAME = 'Marple'
export const SITE_EMAIL_SUPORTE = 'suporte@marple.com.br'
export const SITE_EMAIL_PRIVACIDADE = 'privacidade@marple.com.br'
export const SITE_LOGO_URL = `${SITE_ORIGIN}/logo.png`

export type PublicAudience = 'home' | 'geral' | 'especifico' | 'faq' | 'sobre' | 'legal'

export type PublicRouteDef = {
  path: string
  /** Título absoluto da aba (já inclui | Marple quando aplicável). */
  titleAbsolute: string
  description: string
  keyword: string
  audience: PublicAudience
  priority: number
  inLlms: boolean
  /** Se true, só publica sitemap/llms/links com a flag de contratos. */
  requiresContratosFlag?: boolean
}

export function absoluteUrl(path: string): string {
  if (path === '/') return SITE_ORIGIN
  return `${SITE_ORIGIN}${path}`
}

export const PUBLIC_ROUTES: readonly PublicRouteDef[] = [
  {
    path: '/',
    titleAbsolute: 'Marple — IA Jurídica para Advogados Previdenciários',
    description:
      'Plataforma de IA para advogado previdenciário: gere petições para revisão, organize clientes e processos e use modelos prontos de contrato e procuração.',
    keyword: 'Marple',
    audience: 'home',
    priority: 1,
    inLlms: true,
  },
  {
    path: '/ia-juridica-para-elaboracao-de-pecas',
    titleAbsolute: 'IA Jurídica para Elaboração de Peças | Marple',
    description:
      'IA jurídica para elaboração de peças: rascunhos para o advogado revisar, com foco em direito previdenciário no Marple. Não substitui o profissional nem promete resultado.',
    keyword: 'IA jurídica para elaboração de peças',
    audience: 'geral',
    priority: 0.85,
    inLlms: true,
  },
  {
    path: '/ia-para-advogado-previdenciario',
    titleAbsolute: 'IA para Direito Previdenciário | Marple',
    description:
      'IA para direito previdenciário e IA para advogado previdenciário no Marple: rascunho de peças, organização do caso e chat de apoio. O advogado revisa e assina.',
    keyword: 'IA para direito previdenciário',
    audience: 'especifico',
    priority: 0.9,
    inLlms: true,
  },
  {
    path: '/gerador-de-peticoes-previdenciarias-com-ia',
    titleAbsolute: 'Gerador de Petições Previdenciárias com IA | Marple',
    description:
      'Gere petição previdenciária com IA no Marple: cadastre o cliente, escolha a peça, revise o rascunho e baixe em .docx ou PDF. A assinatura e o protocolo são do advogado.',
    keyword: 'gerador de petições previdenciárias com IA',
    audience: 'especifico',
    priority: 0.9,
    inLlms: true,
  },
  {
    path: '/software-para-advogado-previdenciario',
    titleAbsolute: 'Sistema para Advogado Previdenciário | Marple',
    description:
      'Sistema para advogado previdenciário: clientes, processos, tarefas, equipe, chat, financeiro e portal do cliente no Marple. Ferramenta de apoio ao escritório.',
    keyword: 'software para advogado previdenciário',
    audience: 'especifico',
    priority: 0.9,
    inLlms: true,
  },
  {
    path: '/contrato-de-honorarios-e-procuracao-previdenciario',
    titleAbsolute: 'Contrato de Honorários e Procuração | Marple',
    description:
      'Gere contrato de honorários e procuração previdenciária no Marple com dados do cliente e do escritório. O advogado revisa o modelo antes de usar.',
    keyword: 'contrato de honorários previdenciário',
    audience: 'especifico',
    priority: 0.9,
    inLlms: true,
    requiresContratosFlag: true,
  },
  {
    path: '/ia-para-advogados',
    titleAbsolute: 'IA para Advogados: o que é e como usar | Marple',
    description:
      'O que é IA para advogados, o que ela faz bem, o que não faz e critérios para escolher uma ferramenta. O Marple é especializado em advocacia previdenciária.',
    keyword: 'IA para advogados',
    audience: 'geral',
    priority: 0.8,
    inLlms: true,
  },
  {
    path: '/gerador-de-peticoes-com-ia',
    titleAbsolute: 'Gerador de Petições com IA | Marple',
    description:
      'Como gerar petição com IA: dados do caso, rascunho, revisão obrigatória e protocolo pelo advogado. No Marple o fluxo é voltado ao direito previdenciário.',
    keyword: 'gerador de petições com IA',
    audience: 'geral',
    priority: 0.8,
    inLlms: true,
  },
  {
    path: '/software-juridico-para-advogados',
    titleAbsolute: 'Sistema Jurídico para Advogados | Marple',
    description:
      'O que um sistema jurídico para advogados costuma reunir: clientes, processos, tarefas, equipe, documentos e segurança. O Marple foca em escritórios previdenciários.',
    keyword: 'sistema jurídico para advogados',
    audience: 'geral',
    priority: 0.8,
    inLlms: true,
  },
  {
    path: '/gerador-de-contratos-e-honorarios',
    titleAbsolute: 'Gerador de Contrato de Honorários | Marple',
    description:
      'O que um contrato de honorários costuma estruturar (partes, objeto, pagamento, rescisão) e como o Marple preenche modelos para o advogado previdenciário revisar.',
    keyword: 'gerador de contrato de honorários',
    audience: 'geral',
    priority: 0.8,
    inLlms: true,
    requiresContratosFlag: true,
  },
  {
    path: '/perguntas-frequentes',
    titleAbsolute: 'Perguntas frequentes | Marple',
    description:
      'Perguntas frequentes sobre o Marple: o que é, para quem é, petições com IA, gestão de clientes, dados, planos e limites da ferramenta de apoio ao advogado.',
    keyword: 'perguntas frequentes Marple',
    audience: 'faq',
    priority: 0.8,
    inLlms: true,
  },
  {
    path: '/sobre',
    titleAbsolute: 'Sobre o Marple | Marple IA',
    description:
      'O que é o Marple (Marple IA, Marple jurídico): plataforma de IA para advogados previdenciários, o que faz, o que não faz, para quem é e como falar com o suporte.',
    keyword: 'o que é o Marple',
    audience: 'sobre',
    priority: 0.8,
    inLlms: true,
  },
  {
    path: '/termos',
    titleAbsolute: 'Termos de Uso | Marple',
    description:
      'Termos de Uso do Marple: natureza do serviço como ferramenta de apoio, uso permitido, planos, limitação de responsabilidade e papéis de controlador e operador.',
    keyword: 'termos de uso',
    audience: 'legal',
    priority: 0.3,
    inLlms: true,
  },
  {
    path: '/privacidade',
    titleAbsolute: 'Política de Privacidade | Marple',
    description:
      'Política de Privacidade do Marple: papéis na LGPD, dados tratados, finalidades, contato do encarregado em privacidade@marple.com.br e direitos do titular.',
    keyword: 'política de privacidade',
    audience: 'legal',
    priority: 0.3,
    inLlms: true,
  },
] as const

export function isRoutePublished(route: PublicRouteDef): boolean {
  if (route.requiresContratosFlag && !SEO_PAGINA_CONTRATOS_PUBLICADA) return false
  return true
}

export function publishedPublicRoutes(): PublicRouteDef[] {
  return PUBLIC_ROUTES.filter(isRoutePublished)
}

export function sitemapRoutes(): PublicRouteDef[] {
  return publishedPublicRoutes()
}

export function llmsRoutes(): PublicRouteDef[] {
  return publishedPublicRoutes().filter((r) => r.inLlms)
}

export function routesByAudience(audience: PublicAudience): PublicRouteDef[] {
  return publishedPublicRoutes().filter((r) => r.audience === audience)
}

export function findPublicRoute(path: string): PublicRouteDef | undefined {
  return PUBLIC_ROUTES.find((r) => r.path === path)
}

export function requirePublicRoute(path: string): PublicRouteDef {
  const route = findPublicRoute(path)
  if (!route) {
    throw new Error(`Rota SEO não cadastrada: ${path}`)
  }
  return route
}

/** Prefixos e caminhos que crawlers não devem indexar. */
export const ROBOTS_DISALLOW: readonly string[] = [
  '/api/',
  '/dashboard',
  '/admin',
  '/checkout',
  '/portal',
  '/convite',
  '/aceite',
  '/documento',
  '/onboarding',
  '/escolha',
  '/r/',
  '/auth',
  '/dev',
  '/whatsapp',
  '/lembretes',
  '/login',
  '/registro',
  '/recuperar',
  '/redefinir',
  '/advogados',
  '/advogado',
  '/cartilha',
  '/ia',
  '/clientes',
  '/documentos',
  '/agentes',
  '/configuracoes',
  '/escritorio',
  '/assinatura',
  '/indique',
  '/institucional',
  '/contratos',
  '/analise-previdenciaria',
  '/prazos',
  '/modelos-prontos',
  '/modelos',
  '/editor',
  '/tarefas',
  '/equipe',
  // /blog = Blog Jurídico privado do dashboard (não é blog público de marketing)
  '/blog',
  '/newsletter',
  '/processos',
  '/suporte',
  '/controladoria',
  '/chat',
  '/financeiro',
  '/ferramentas',
  '/honorarios',
  '/jurisdicao',
  '/usuarios',
]

/**
 * UAs de busca/IA que devem permanecer permitidos (via `User-agent: *` no
 * `app/robots.ts` + liberação no Cloudflare AI Crawl Control). Não duplicar
 * regras por UA no robots do app — evita ClaudeBot bloqueado e liberado juntos.
 */
export const SEARCH_AND_AI_USER_AGENTS: readonly string[] = [
  'Googlebot',
  'Bingbot',
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'PerplexityBot',
  'Google-Extended',
  'Applebot-Extended',
]
