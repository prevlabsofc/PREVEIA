/**
 * Fetch de fontes com User-Agent, timeout e retry.
 */

import {
  MONITOR_FETCH_RETRIES,
  MONITOR_FETCH_TIMEOUT_MS,
  MONITOR_RETRY_DELAY_MS,
  MONITOR_USER_AGENT,
} from './constantes'

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

export type FetchFonteResult =
  | { ok: true; corpo: string; contentType: string | null; status: number }
  | { ok: false; erro: string; status?: number }

export async function fetchFonte(
  url: string,
  opts?: { timeoutMs?: number; retries?: number },
): Promise<FetchFonteResult> {
  const timeoutMs = opts?.timeoutMs ?? MONITOR_FETCH_TIMEOUT_MS
  const retries = opts?.retries ?? MONITOR_FETCH_RETRIES
  let lastErr = 'falha desconhecida'

  for (let tentativa = 0; tentativa <= retries; tentativa++) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      const res = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: ctrl.signal,
        headers: {
          'User-Agent': MONITOR_USER_AGENT,
          Accept: 'application/json, text/html, application/xml, text/xml, */*',
        },
      })
      clearTimeout(timer)
      if (!res.ok) {
        lastErr = `HTTP ${res.status}`
        if (res.status >= 500 && tentativa < retries) {
          await sleep(MONITOR_RETRY_DELAY_MS * (tentativa + 1))
          continue
        }
        return { ok: false, erro: lastErr, status: res.status }
      }
      const corpo = await res.text()
      return {
        ok: true,
        corpo,
        contentType: res.headers.get('content-type'),
        status: res.status,
      }
    } catch (e) {
      clearTimeout(timer)
      lastErr = e instanceof Error ? e.message : 'erro de rede'
      if (tentativa < retries) {
        await sleep(MONITOR_RETRY_DELAY_MS * (tentativa + 1))
        continue
      }
    }
  }

  return { ok: false, erro: lastErr }
}

/** Hash estável do conteúdo (só processa o que mudou). */
export async function hashConteudo(corpo: string): Promise<string> {
  const data = new TextEncoder().encode(corpo)
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', data)
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }
  // Fallback Node
  const { createHash } = await import('node:crypto')
  return createHash('sha256').update(corpo).digest('hex')
}
