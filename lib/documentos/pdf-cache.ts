/**
 * Cache de PDF da petição no Storage (sob demanda).
 * Paths guardados em form_data; invalidar ao editar o conteúdo.
 */

export const CHAVE_PDF_PETICAO_PATH = '_pdf_peticao_path'
export const CHAVE_PDF_FOLHA_PATH = '_pdf_folha_path'
export const CHAVE_PDF_CAPA_PATH = '_pdf_capa_path'
export const CHAVE_PDF_CONTENT_HASH = '_pdf_content_hash'

export function hashConteudoParaPdf(texto: string): string {
  const s = String(texto || '')
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16)
}

export function pdfCacheValido(
  form: Record<string, unknown> | null | undefined,
  textoAtual: string,
): boolean {
  if (!form) return false
  const path = String(form[CHAVE_PDF_PETICAO_PATH] || '').trim()
  const hash = String(form[CHAVE_PDF_CONTENT_HASH] || '').trim()
  if (!path || !hash) return false
  return hash === hashConteudoParaPdf(textoAtual)
}

export function limparChavesPdfCache(
  form: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...form }
  delete next[CHAVE_PDF_PETICAO_PATH]
  delete next[CHAVE_PDF_FOLHA_PATH]
  delete next[CHAVE_PDF_CAPA_PATH]
  delete next[CHAVE_PDF_CONTENT_HASH]
  return next
}

export function storagePathPdfPeticao(documentId: string): string {
  return `documentos/${documentId}/peticao.pdf`
}
