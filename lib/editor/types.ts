/**
 * Tipos locais do editor Word-like (F1-08).
 * Mantidos fora de database.types.ts para evitar conflito multi-agente.
 * Após aplicar a migration F e regenerar types, pode-se alinhar com Database.
 */

export type OrigemVersao =
  | 'gerado'
  | 'manual'
  | 'chat'
  | 'correcao_automatica'
  | 'restaurado'

/** Linha de public.documento_versoes (migration 20261216_F). */
export type DocumentoVersao = {
  id: string
  document_id: string
  lawyer_id: string
  office_id: string | null
  conteudo: string
  origem: OrigemVersao
  rotulo: string | null
  created_at: string
}

export type DocumentoVersaoInsert = {
  document_id: string
  lawyer_id: string
  office_id?: string | null
  conteudo: string
  origem?: OrigemVersao
  rotulo?: string | null
}

export type DiffParte =
  | { tipo: 'igual'; texto: string }
  | { tipo: 'removido'; texto: string }
  | { tipo: 'adicionado'; texto: string }

export type PropostaEdicaoChat = {
  instrucao: string
  htmlAntes: string
  htmlDepois: string
  /** false quando veio do stream real (/api/documento-editar). */
  mock: boolean
}

/**
 * COTA (feature 8 / F1-05):
 * - Editar à mão no TipTap / painel NÃO consome cota.
 * - Cada pedido no chat de edição = 1 mensagem (checarEConsumirCota).
 * - Não conta como petição.
 */
export const EDITOR_COTA_DOCS = {
  edicaoManualConsomeCota: false,
  pedidoChatConsomeMensagens: 1,
  pedidoChatConsomePeticao: false,
} as const
