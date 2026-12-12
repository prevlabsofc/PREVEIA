/**
 * Tipos locais do editor Word-like (F1-08).
 * Mantidos fora de database.types.ts para evitar conflito multi-agente.
 * Após aplicar a migration F e regenerar types, pode-se alinhar com Database.
 */

export type OrigemVersao = 'manual' | 'chat'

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
  /** Mock até integrar lib/ia + cota. */
  mock: true
}

/**
 * COTA — documentação (Prompt F):
 * - Editar à mão no TipTap NÃO consome cota de mensagens.
 * - Cada pedido no chat do editor, quando integrado, contará 1 mensagem
 *   via lib/planos/cota.ts (TODO-INTEGRACAO).
 */
export const EDITOR_COTA_DOCS = {
  edicaoManualConsomeCota: false,
  pedidoChatConsomeMensagens: 1,
} as const
