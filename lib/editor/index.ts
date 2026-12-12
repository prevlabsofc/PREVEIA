/**
 * Editor Word-like (F1-08 / Prompt F).
 *
 * Stack: TipTap + mammoth (docx→html) + docx (html→docx).
 * Edição manual não consome cota; chat contará 1 mensagem quando integrado.
 */

export type {
  DiffParte,
  DocumentoVersao,
  DocumentoVersaoInsert,
  OrigemVersao,
  PropostaEdicaoChat,
} from '@/lib/editor/types'
export { EDITOR_COTA_DOCS } from '@/lib/editor/types'

export { FontSize } from '@/lib/editor/font-size'
export { diffHtmlComoTexto, diffLinhas, htmlParaTextoPlano } from '@/lib/editor/diff'
export { docxParaHtml, htmlParaDocxBlob } from '@/lib/editor/docx-io'
export {
  criarVersao,
  listarVersoes,
  restaurarVersao,
  rotuloOrigem,
} from '@/lib/editor/versoes'
export { pedirEdicaoViaChat } from '@/lib/editor/ia-edicao'
export type { PedidoEdicaoChat } from '@/lib/editor/ia-edicao'
