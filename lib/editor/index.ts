/**
 * Editor Word-like (F1-08) + edição pelo chat com prévia ao vivo (feature 8).
 *
 * Stack: TipTap + mammoth (docx→html) + docx / PizZip (ops no .docx original).
 * Edição manual não consome cota; cada pedido no chat = 1 mensagem.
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

export type {
  EdicaoStreamEvt,
  OpAplicadaLocal,
  ParagrafoDoc,
  ParagrafoOp,
  ParagrafoOpTipo,
  StatusOpLocal,
} from '@/lib/editor/paragrafo-ops'
export {
  anotarRiscosOp,
  aplicarOpEmParagrafos,
  normalizarOpsDaIa,
  paragrafosParaTexto,
  textoParaParagrafos,
  uidOp,
} from '@/lib/editor/paragrafo-ops'

export {
  aceitarOp,
  aceitarTudo,
  confirmarOpPendente,
  desfazerTudo,
  estadoEdicaoInicial,
  iniciarEdicaoViaChat,
  persistirEdicaoAceita,
  recusarOp,
  textoDoEstado,
} from '@/lib/editor/edicao-cliente'
export type { EstadoEdicaoAoVivo } from '@/lib/editor/edicao-cliente'
