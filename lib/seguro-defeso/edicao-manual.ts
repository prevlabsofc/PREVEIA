/**
 * Estado de edição manual Seguro-Defeso (petição + folha).
 * Persistido em form_data com chaves `_sd_*` (sem migration obrigatória).
 * Migration 20270352 espelha colunas opcionais quando aplicada.
 */

export type ParteEditorSd = 'peticao' | 'folha'

const PREFIX = '_sd_'

export function chaveEditorSd(
  sufixo:
    | 'html_peticao'
    | 'html_peticao_original'
    | 'html_folha'
    | 'html_folha_original'
    | 'docx_folha_b64'
    | 'docx_peticao_b64'
    | 'editado_manualmente'
    | 'mostrar_estrutura',
): string {
  return `${PREFIX}${sufixo}`
}

export function isChaveReservadaEditorSd(chave: string): boolean {
  return chave.startsWith(PREFIX)
}

/** Remove chaves de editor antes de regenerar a partir do formulário. */
export function formSemChavesEditorSd(
  form: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(form)) {
    if (isChaveReservadaEditorSd(k)) continue
    out[k] = v
  }
  return out
}

export function documentoEditadoManualmente(
  form: Record<string, string>,
): boolean {
  const v = String(form[chaveEditorSd('editado_manualmente')] || '').trim()
  return v === '1' || v === 'true' || v === 'sim'
}

export function marcarEditadoManualmente(
  form: Record<string, string>,
  editado: boolean,
): Record<string, string> {
  const out = { ...form }
  if (editado) out[chaveEditorSd('editado_manualmente')] = '1'
  else delete out[chaveEditorSd('editado_manualmente')]
  return out
}

export function htmlEditadoDoForm(
  form: Record<string, string>,
  parte: ParteEditorSd,
): string {
  const key =
    parte === 'peticao'
      ? chaveEditorSd('html_peticao')
      : chaveEditorSd('html_folha')
  return String(form[key] || '').trim()
}

export function htmlOriginalDoForm(
  form: Record<string, string>,
  parte: ParteEditorSd,
): string {
  const key =
    parte === 'peticao'
      ? chaveEditorSd('html_peticao_original')
      : chaveEditorSd('html_folha_original')
  return String(form[key] || '').trim()
}

export function gravarHtmlEditorNoForm(
  form: Record<string, string>,
  parte: ParteEditorSd,
  html: string,
  opts?: { comoOriginal?: boolean },
): Record<string, string> {
  const out = { ...form }
  const keyEdit =
    parte === 'peticao'
      ? chaveEditorSd('html_peticao')
      : chaveEditorSd('html_folha')
  const keyOrig =
    parte === 'peticao'
      ? chaveEditorSd('html_peticao_original')
      : chaveEditorSd('html_folha_original')
  const trimmed = String(html || '').trim()
  out[keyEdit] = trimmed
  if (opts?.comoOriginal || !String(out[keyOrig] || '').trim()) {
    out[keyOrig] = trimmed
  }
  return marcarEditadoManualmente(out, true)
}

export function restaurarHtmlGeradoNoForm(
  form: Record<string, string>,
  parte: ParteEditorSd,
): Record<string, string> {
  const out = { ...form }
  const original = htmlOriginalDoForm(form, parte)
  const keyEdit =
    parte === 'peticao'
      ? chaveEditorSd('html_peticao')
      : chaveEditorSd('html_folha')
  if (original) out[keyEdit] = original
  else delete out[keyEdit]

  const aindaEditado =
    Boolean(htmlEditadoDoForm(out, 'peticao')) ||
    Boolean(htmlEditadoDoForm(out, 'folha'))
  return marcarEditadoManualmente(out, aindaEditado)
}

/**
 * Extrai HTML interno da folha/petição (remove wrappers pdf-page se houver)
 * para alimentar o TipTap.
 */
export function htmlCorpoParaEditor(html: string): string {
  const raw = String(html || '').trim()
  if (!raw) return '<p></p>'
  // Se já é fragmento tipado, devolve
  if (!/pdf-page|folha-rosto-preview/i.test(raw)) {
    return raw.startsWith('<') ? raw : `<p>${escapeHtmlBasico(raw)}</p>`
  }
  // Preferir conteúdo interno da primeira página
  const m = /<div[^>]*class="[^"]*pdf-page[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(
    raw,
  )
  if (m?.[1]?.trim()) return m[1].trim()
  const m2 =
    /<div[^>]*class="[^"]*folha-rosto-preview[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(
      raw,
    )
  if (m2?.[1]?.trim()) return m2[1].trim()
  return raw
}

function escapeHtmlBasico(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/** Esconde marcadores internos SD (<<<SD_…>>> / "SD P I 3") no HTML do editor. */
export function ocultarMarcadoresEstruturaSd(
  html: string,
  mostrar: boolean,
): string {
  if (mostrar) return html
  return String(html || '')
    .replace(/<<<\s*\/?SD_[A-Z0-9_]+\s*>>>/gi, '')
    .replace(/\bSD\s+P(?:et)?(?:icao)?\s*[IVXLC\d]+(?:\s*\d+)?\b/gi, '')
    .replace(/\bSD\s+[A-Z](?:\s+\d+){1,3}\b/g, '')
}
