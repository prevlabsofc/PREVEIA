/** Tipos dos modelos pessoais (clonagem DOCX/PDF — Marple). */

export type VisibilidadeModeloPessoal = 'privado' | 'escritorio'

export type StatusModeloPessoal = 'rascunho' | 'aprovado' | 'arquivado'

export type VariavelModeloPessoal = {
  /** Chave snake_case sem chaves — ex.: cliente_nome → {{cliente_nome}} */
  chave: string
  rotulo: string
  /** Trecho literal encontrado no original (para substituição). */
  valor_exemplo?: string
  /** Origem sugerida: cliente | processo | advogado | manual */
  origem?: 'cliente' | 'processo' | 'advogado' | 'manual' | string
  /** Mapeamento opcional para chave canônica de lib/modelos/variaveis.ts */
  mapa_canonico?: string | null
}

export type ModeloPessoal = {
  id: string
  lawyer_id: string
  autor_id: string | null
  office_id: string | null
  nome: string
  titulo?: string | null
  tipo?: string | null
  categoria?: string | null
  conteudo: string
  compartilhado?: boolean
  visibilidade: VisibilidadeModeloPessoal
  arquivo_original_path: string | null
  arquivo_original_nome: string | null
  arquivo_mime: string | null
  arquivo_template_path: string | null
  preview_original: string | null
  preview_clone: string | null
  variaveis: VariavelModeloPessoal[]
  versao: number
  status: StatusModeloPessoal
  aviso_pdf: boolean
  created_at: string
  updated_at: string
  /** Join opcional — nome do autor para UI "Modelo de {nome}". */
  autor_nome?: string | null
}

export type ModeloPessoalVersao = {
  id: string
  modelo_id: string
  versao: number
  autor_id: string
  arquivo_template_path: string | null
  preview_clone: string | null
  variaveis: VariavelModeloPessoal[]
  conteudo: string | null
  nota: string | null
  created_at: string
}

export type ResultadoClonagem = {
  previewOriginal: string
  previewClone: string
  templateBuffer: Buffer | null
  variaveis: VariavelModeloPessoal[]
  avisoPdf: boolean
  mimeTemplate: string
}

export const BUCKET_MODELOS_PESSOAIS = 'modelos-pessoais'

export function rotuloAutorModelo(nome: string | null | undefined): string {
  const n = (nome || '').trim()
  return n ? `Modelo de ${n}` : 'Modelo pessoal'
}

export function tokenVariavelPessoal(chave: string): string {
  return `{{${chave}}}`
}
