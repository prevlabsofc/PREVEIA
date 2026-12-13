/**
 * Tipos do Institucional (Tarefa B): orientações, cartilhas, seções, uso.
 */

export const BUCKET_INSTITUCIONAL = 'institucional' as const

export const TIPOS_CONTEUDO_INST = [
  'orientacao',
  'cartilha',
  'secao_item',
] as const

export type TipoConteudoInstitucional = (typeof TIPOS_CONTEUDO_INST)[number]

export const ORIGENS_CONTEUDO_INST = ['marple', 'escritorio', 'pessoal'] as const
export type OrigemConteudoInstitucional = (typeof ORIGENS_CONTEUDO_INST)[number]

export const VISIBILIDADES_CONTEUDO_INST = [
  'publico',
  'escritorio',
  'privado',
] as const
export type VisibilidadeConteudoInstitucional =
  (typeof VISIBILIDADES_CONTEUDO_INST)[number]

export type ConteudoInstitucional = {
  id: string
  tipo: TipoConteudoInstitucional
  secao_id: string | null
  titulo: string
  corpo: string
  arquivo_path: string | null
  origem: OrigemConteudoInstitucional
  office_id: string | null
  owner_id: string | null
  visibilidade: VisibilidadeConteudoInstitucional
  ativo: boolean
  ordem: number
  created_at: string
  updated_at: string
}

export type SecaoInstitucional = {
  id: string
  office_id: string
  nome: string
  icone: string
  ordem: number
  created_at: string
  updated_at: string
}

export type CartilhaLinkPublico = {
  id: string
  token: string
  conteudo_id: string
  expira_em: string
  created_by: string | null
  created_at: string
}

export const RECURSOS_USO = [
  'doc_rapido',
  'orientacao',
  'cartilha',
  'secao',
] as const
export type RecursoUsoEvento = (typeof RECURSOS_USO)[number]

export const ACOES_USO = [
  'ver',
  'baixar',
  'preencher',
  'compartilhar',
  'criar',
] as const
export type AcaoUsoEvento = (typeof ACOES_USO)[number]

export type UsoEventoInput = {
  office_id?: string | null
  user_id?: string | null
  recurso: RecursoUsoEvento
  acao: AcaoUsoEvento
  item_id?: string | null
}

/** Abas de topo do Institucional (além das seções custom). */
export const ABAS_INSTITUCIONAL = [
  'cadastro',
  'docs',
  'orientacoes',
  'cartilhas',
  'mais',
] as const

export type AbaInstitucional = (typeof ABAS_INSTITUCIONAL)[number]

export const MAX_SECOES_ESCRITORIO = 10

export const ICONES_SECAO = [
  'folder',
  'book',
  'file-text',
  'bookmark',
  'briefcase',
  'scale',
  'users',
  'star',
  'link',
  'archive',
] as const

export type IconeSecao = (typeof ICONES_SECAO)[number]

/** Sub-abas de Docs Rápidos. */
export const DOCS_RAPIDOS_CATEGORIAS = [
  'contrato',
  'procuracao',
  'declaracao',
] as const

export type DocRapidoCategoria = (typeof DOCS_RAPIDOS_CATEGORIAS)[number]

export function rotuloDocRapidoCategoria(cat: string): string {
  const map: Record<string, string> = {
    contrato: 'Contratos',
    procuracao: 'Procurações',
    declaracao: 'Declarações',
  }
  return map[cat] || cat
}
