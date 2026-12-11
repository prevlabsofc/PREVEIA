/** Helpers de prévia seguros para Client Components (sem docxtemplater/jsPDF). */

export const PLACEHOLDER_PREENCHER = '[preencher]'

/** Aplica dados no preview textual (substitui {{chave}}). */
export function aplicarDadosNoPreview(
  preview: string,
  dados: Record<string, string>,
): string {
  let out = preview || ''
  for (const [chave, valor] of Object.entries(dados)) {
    const token = `{{${chave}}}`
    const v = (valor || '').trim() || PLACEHOLDER_PREENCHER
    out = out.split(token).join(v)
  }
  out = out.replace(/\{\{[a-z0-9_]+\}\}/gi, PLACEHOLDER_PREENCHER)
  return out
}

/** Destaca {{marcadores}} / [preencher] em HTML seguro para prévia. */
export function highlightPreviewHtml(texto: string): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
  let html = esc(texto)
  html = html.replace(
    /(\{\{[a-z0-9_]+\}\}|\[preencher\])/gi,
    '<mark style="background:#FEF08A;color:#1E1E1E;padding:0 2px;border-radius:2px">$1</mark>',
  )
  return html.replace(/\n/g, '<br/>')
}
