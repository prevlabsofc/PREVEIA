/** Query string + scroll da lista /documentos (voltar do navegador). */

export const DOCS_LIST_SCROLL_KEY = 'marple:documentos:scroll'
export const DOCS_LIST_RETURN_KEY = 'marple:documentos:return'

export type DocsListQuery = {
  q: string
  arquivados: boolean
}

export function parseDocsListQuery(
  params: URLSearchParams | { get: (k: string) => string | null },
): DocsListQuery {
  const q = (params.get('q') || '').trim()
  const arquivados =
    params.get('arquivados') === '1' || params.get('arquivados') === 'true'
  return { q, arquivados }
}

export function buildDocsListSearch(query: DocsListQuery): string {
  const p = new URLSearchParams()
  const q = query.q.trim()
  if (q) p.set('q', q)
  if (query.arquivados) p.set('arquivados', '1')
  const s = p.toString()
  return s ? `?${s}` : ''
}

export function saveDocsListScroll(y: number): void {
  try {
    sessionStorage.setItem(DOCS_LIST_SCROLL_KEY, String(Math.max(0, Math.round(y))))
  } catch {
    /* ignore */
  }
}

export function readDocsListScroll(): number | null {
  try {
    const raw = sessionStorage.getItem(DOCS_LIST_SCROLL_KEY)
    if (raw == null) return null
    const n = Number(raw)
    return Number.isFinite(n) && n >= 0 ? n : null
  } catch {
    return null
  }
}

export function clearDocsListScroll(): void {
  try {
    sessionStorage.removeItem(DOCS_LIST_SCROLL_KEY)
  } catch {
    /* ignore */
  }
}

export function saveDocsListReturnPath(pathWithQuery: string): void {
  try {
    sessionStorage.setItem(DOCS_LIST_RETURN_KEY, pathWithQuery)
  } catch {
    /* ignore */
  }
}

export function readDocsListReturnPath(): string | null {
  try {
    return sessionStorage.getItem(DOCS_LIST_RETURN_KEY)
  } catch {
    return null
  }
}

export function logDocsPerf(label: string, ms: number, extra?: string): void {
  if (process.env.NODE_ENV !== 'development') return
  const suffix = extra ? ` · ${extra}` : ''
  console.info(`[documentos] ${label}: ${Math.round(ms)}ms${suffix}`)
}
