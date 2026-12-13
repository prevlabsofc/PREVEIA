/**
 * Tipos do conteúdo FASE 4 / Prompt Q (modelos prontos + curso + visibilidade).
 */

export const BUCKET_CONTEUDO_MODELOS = 'conteudo-modelos' as const
export const BUCKET_CONTEUDO_CURSO = 'conteudo-curso' as const
/** Bucket privado dos 12 .docx base (originais/custodio/generico). */
export const BUCKET_MODELOS_BASE = 'modelos-base' as const

export const PLANOS_CONTEUDO = [
  'trial',
  'starter',
  'plus',
  'premium',
  'enterprise',
] as const

export type PlanoConteudo = (typeof PLANOS_CONTEUDO)[number]

export type RecursoConteudoTipo = 'modelo' | 'modulo' | 'aula'

export type VisibilidadeConteudo = {
  vis_publico: boolean
  vis_liberado: boolean
  vis_pessoas: boolean
  planos_liberados: string[]
}

export type AcessoConteudo = {
  id: string
  recurso_tipo: RecursoConteudoTipo
  recurso_id: string
  lawyer_id: string | null
  office_id: string | null
  created_at: string
}

export type FamiliaModeloPronto = 'custodio' | 'generico' | 'proprio'

export type ModeloPronto = VisibilidadeConteudo & {
  id: string
  titulo: string
  categoria: string
  beneficio: string
  descricao: string
  revisado_em: string | null
  arquivo_path: string | null
  arquivo_nome: string | null
  arquivo_bytes: number | null
  /** MODELOS-PRONTOS — origem/familia */
  slug: string | null
  familia: FamiliaModeloPronto | null
  chave_modelo: string | null
  arquivo_imprimir_path: string | null
  arquivo_imprimir_nome: string | null
  arquivo_imprimir_bytes: number | null
  arquivo_template_path: string | null
  arquivo_template_nome: string | null
  arquivo_template_bytes: number | null
  office_id: string | null
  modo_preenchimento: 'campos' | 'so_imprimir'
  publicado: boolean
  ordem: number
  created_by: string | null
  created_at: string
  updated_at: string
}

export type CursoModulo = VisibilidadeConteudo & {
  id: string
  titulo: string
  descricao: string
  ordem: number
  publicado: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export type CursoAula = VisibilidadeConteudo & {
  id: string
  modulo_id: string
  titulo: string
  descricao: string
  ordem: number
  publicado: boolean
  video_url: string | null
  video_path: string | null
  herdar_visibilidade: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export type CursoMaterial = {
  id: string
  aula_id: string
  tipo: 'imagem' | 'pdf' | 'outro'
  titulo: string
  arquivo_path: string
  arquivo_nome: string | null
  ordem: number
  created_at: string
}

export type AulaProgresso = {
  id: string
  aula_id: string
  lawyer_id: string
  concluido_em: string
}

export type FiltrosModelosProntos = {
  q?: string
  categoria?: string
  beneficio?: string
}

export const CATEGORIAS_MODELO_PRONTO = [
  'contrato',
  'peticao',
  'procuracao',
  'requerimento',
  'declaracao',
  'outro',
] as const

export type CategoriaModeloPronto = (typeof CATEGORIAS_MODELO_PRONTO)[number]

export function rotuloCategoriaModelo(cat: string): string {
  const map: Record<string, string> = {
    contrato: 'Contrato',
    peticao: 'Petição',
    procuracao: 'Procuração',
    requerimento: 'Requerimento',
    declaracao: 'Declaração',
    outro: 'Outro',
    geral: 'Geral',
  }
  return map[cat] || cat
}
