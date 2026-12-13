/**
 * Catálogo de funções/documentos para personalização do escritório.
 * Alinhado a rotas/menus reais do produto.
 */

export type FuncaoChave =
  | 'peticao'
  | 'analise_previdenciaria'
  | 'contratos'
  | 'procuracoes'
  | 'declaracoes'
  | 'orientacoes'
  | 'cartilhas'
  | 'portal_cliente'
  | 'intimacoes'
  | 'whatsapp'
  | 'tarefas'
  | 'prazos'
  | 'controladoria'
  | 'jurisprudencia'
  | 'docs_rapidos'
  | 'modelos'
  | 'clientes'
  | 'financeiro'
  | 'processos'
  | 'chat_interno'
  | 'equipe'
  | 'ia'

export type FuncaoCategoria = 'producao' | 'institucional' | 'gestao' | 'comunicacao' | 'sistema'

export type DefinicaoFuncao = {
  chave: FuncaoChave
  label: string
  descricao?: string
  categoria: FuncaoCategoria
  /** Rotas que somem / retornam 403 quando desligada. */
  rotas: string[]
  /** Módulo legado (modulos_ativos) correspondente, se houver. */
  moduloId?: string
  /** IDs de atalhos do chat que dependem desta função. */
  atalhoIds?: string[]
  locked?: boolean
}

export const FUNCOES_CATALOGO: readonly DefinicaoFuncao[] = [
  {
    chave: 'peticao',
    label: 'Petição',
    categoria: 'producao',
    rotas: ['/agentes', '/ia'],
    moduloId: 'agentes',
    atalhoIds: ['peticao', 'analisar_peticao', 'clonar_peticao'],
  },
  {
    chave: 'analise_previdenciaria',
    label: 'Análise previdenciária',
    categoria: 'producao',
    rotas: ['/analise-previdenciaria'],
    moduloId: 'analise-previdenciaria',
    atalhoIds: ['analise'],
  },
  {
    chave: 'contratos',
    label: 'Contratos',
    categoria: 'producao',
    rotas: ['/contratos', '/honorarios'],
    moduloId: 'honorarios',
    atalhoIds: ['contrato'],
  },
  {
    chave: 'procuracoes',
    label: 'Procurações',
    categoria: 'producao',
    rotas: ['/institucional'],
    atalhoIds: ['procuracao'],
  },
  {
    chave: 'declaracoes',
    label: 'Declarações',
    categoria: 'producao',
    rotas: ['/institucional'],
  },
  {
    chave: 'docs_rapidos',
    label: 'Docs rápidos',
    categoria: 'institucional',
    rotas: ['/institucional'],
  },
  {
    chave: 'orientacoes',
    label: 'Orientações',
    categoria: 'institucional',
    rotas: ['/institucional'],
  },
  {
    chave: 'cartilhas',
    label: 'Cartilhas',
    categoria: 'institucional',
    rotas: ['/institucional', '/cartilha'],
  },
  {
    chave: 'portal_cliente',
    label: 'Portal do cliente',
    categoria: 'comunicacao',
    rotas: ['/portal'],
  },
  {
    chave: 'intimacoes',
    label: 'Intimações',
    categoria: 'gestao',
    rotas: ['/intimacoes', '/processos'],
  },
  {
    chave: 'whatsapp',
    label: 'WhatsApp',
    categoria: 'comunicacao',
    rotas: ['/whatsapp'],
  },
  {
    chave: 'tarefas',
    label: 'Tarefas',
    categoria: 'gestao',
    rotas: ['/tarefas'],
    moduloId: 'tarefas',
    atalhoIds: ['tarefa'],
  },
  {
    chave: 'prazos',
    label: 'Prazos',
    categoria: 'gestao',
    rotas: ['/prazos'],
    moduloId: 'prazos',
    atalhoIds: ['prazo'],
  },
  {
    chave: 'controladoria',
    label: 'Controladoria',
    categoria: 'gestao',
    rotas: ['/financeiro'],
    moduloId: 'financeiro',
  },
  {
    chave: 'jurisprudencia',
    label: 'Jurisprudência',
    categoria: 'producao',
    rotas: ['/jurisprudencia'],
    moduloId: 'jurisprudencia',
  },
  {
    chave: 'modelos',
    label: 'Modelos',
    categoria: 'producao',
    rotas: ['/modelos', '/modelos-prontos'],
    moduloId: 'modelos',
  },
  {
    chave: 'clientes',
    label: 'Clientes',
    categoria: 'gestao',
    rotas: ['/clientes'],
    moduloId: 'clientes',
    locked: true,
  },
  {
    chave: 'financeiro',
    label: 'Financeiro',
    categoria: 'gestao',
    rotas: ['/financeiro'],
    moduloId: 'financeiro',
  },
  {
    chave: 'processos',
    label: 'Processos',
    categoria: 'gestao',
    rotas: ['/processos'],
    moduloId: 'processos',
  },
  {
    chave: 'chat_interno',
    label: 'Chat interno',
    categoria: 'comunicacao',
    rotas: ['/chat'],
    moduloId: 'chat',
  },
  {
    chave: 'equipe',
    label: 'Equipe',
    categoria: 'gestao',
    rotas: ['/equipe'],
    moduloId: 'equipe',
  },
  {
    chave: 'ia',
    label: 'Marple IA',
    categoria: 'sistema',
    rotas: ['/ia'],
    moduloId: 'ia',
  },
] as const

/** Prefixo de chaves de documentos/PDFs padrão. */
export const DOC_CHAVE_PREFIX = 'doc:' as const

export function chaveDocumento(tipo: 'modelo' | 'cartilha' | 'orientacao', id: string): string {
  return `${DOC_CHAVE_PREFIX}${tipo}:${id}`
}

export function parseChaveDocumento(
  chave: string,
): { tipo: string; id: string } | null {
  if (!chave.startsWith(DOC_CHAVE_PREFIX)) return null
  const rest = chave.slice(DOC_CHAVE_PREFIX.length)
  const idx = rest.indexOf(':')
  if (idx <= 0) return null
  return { tipo: rest.slice(0, idx), id: rest.slice(idx + 1) }
}

export function definicaoFuncao(chave: string): DefinicaoFuncao | undefined {
  return FUNCOES_CATALOGO.find((f) => f.chave === chave)
}

export function chaveFuncaoPorRota(pathname: string): FuncaoChave | null {
  const path = pathname.split('?')[0].replace(/\/$/, '') || '/'
  for (const f of FUNCOES_CATALOGO) {
    for (const r of f.rotas) {
      if (path === r || path.startsWith(r + '/')) return f.chave
    }
  }
  return null
}

export function chaveFuncaoPorAtalho(atalhoId: string): FuncaoChave | null {
  for (const f of FUNCOES_CATALOGO) {
    if (f.atalhoIds?.includes(atalhoId)) return f.chave
  }
  return null
}

export const MSG_FUNCAO_DESATIVADA =
  'Essa função está desativada no seu escritório' as const
