/**
 * Fetch JSON com checagem de content-type e mensagens amigáveis (PT).
 * Evita o erro do Safari: "The string did not match the expected pattern"
 * ao chamar res.json() em HTML/corpo vazio.
 */

import { showToast } from '@/lib/ui/toast'

export class ApiError extends Error {
  readonly status: number
  readonly body: unknown
  readonly friendlyMessage: string

  constructor(status: number, friendlyMessage: string, body: unknown = null) {
    super(friendlyMessage)
    this.name = 'ApiError'
    this.status = status
    this.body = body
    this.friendlyMessage = friendlyMessage
  }
}

export type FetchJsonOptions = RequestInit & {
  /** Mensagem amigável em PT (alias: erroAmigavel) */
  friendlyError?: string
  erroAmigavel?: string
  /** Se true (padrão), mostra toast em erro — desative se o caller tratar toast */
  toast?: boolean
  /** Lança ApiError em falha (default: false) */
  throwOnError?: boolean
  /** Não mostra toast mesmo com toast=true */
  silent?: boolean
  /** Retries em falha de rede (máx. 2). Default 0. */
  retries?: number
}

function contentTypeEhJson(contentType: string | null): boolean {
  if (!contentType) return false
  const base = contentType.split(';')[0]?.trim().toLowerCase() ?? ''
  return base === 'application/json' || base.endsWith('+json')
}

/** Extrai texto de erro de payloads `{ erro }`, `{ error }`, etc. */
export function mensagemErroApi(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback
  const o = body as Record<string, unknown>
  for (const key of ['erro', 'error', 'message', 'detalhe', 'msg'] as const) {
    const v = o[key]
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return fallback
}

async function lerCorpoJson<T>(res: Response): Promise<T | null> {
  const ct = res.headers.get('content-type')
  const texto = await res.text().catch(() => '')
  if (!texto) {
    if (!res.ok) return null
    // 204 / corpo vazio em OK
    return {} as T
  }
  const pareceJson =
    contentTypeEhJson(ct) ||
    texto.trim().startsWith('{') ||
    texto.trim().startsWith('[')
  if (!pareceJson) {
    console.error('[http] resposta não é JSON', {
      status: res.status,
      url: res.url,
      contentType: ct,
      amostra: texto.slice(0, 240),
    })
    return null
  }
  try {
    return JSON.parse(texto) as T
  } catch (e) {
    console.error('[http] falha ao interpretar JSON', {
      status: res.status,
      url: res.url,
      amostra: texto.slice(0, 240),
      e,
    })
    return null
  }
}

export type FetchJsonResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; data: T | null; error: ApiError; erro: string }

/**
 * `fetch` + parse JSON seguro. Em erro, loga detalhes no console e devolve mensagem amigável.
 */
export async function fetchJson<T = Record<string, unknown>>(
  input: RequestInfo | URL,
  options: FetchJsonOptions = {},
): Promise<FetchJsonResult<T>> {
  const {
    friendlyError,
    erroAmigavel,
    toast = false,
    throwOnError = false,
    silent = false,
    retries = 0,
    ...init
  } = options
  const msgPadrao =
    friendlyError ||
    erroAmigavel ||
    'Não foi possível completar a solicitação. Tente novamente.'

  const maxRetries = Math.min(Math.max(0, retries), 2)
  let res: Response | null = null
  let lastNetErr: unknown = null
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      res = await fetch(input, init)
      lastNetErr = null
      break
    } catch (e) {
      lastNetErr = e
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 300 * (attempt + 1)))
        continue
      }
    }
  }
  if (!res) {
    console.error('[http] falha de rede', { input, e: lastNetErr })
    const error = new ApiError(0, msgPadrao, lastNetErr)
    if (toast && !silent) showToast(msgPadrao, 'erro')
    if (throwOnError) throw error
    return { ok: false, status: 0, data: null, error, erro: msgPadrao }
  }

  const data = await lerCorpoJson<T>(res)

  if (!res.ok) {
    const msg = data != null ? mensagemErroApi(data, msgPadrao) : msgPadrao
    console.error('[http] erro HTTP', {
      status: res.status,
      url: res.url,
      body: data,
    })
    const error = new ApiError(res.status, msg, data)
    if (toast && !silent) showToast(msg, 'erro')
    if (throwOnError) throw error
    return { ok: false, status: res.status, data, error, erro: msg }
  }

  if (data === null) {
    console.error('[http] corpo JSON ausente em resposta OK', {
      status: res.status,
      url: res.url,
    })
    const error = new ApiError(res.status, msgPadrao, null)
    if (toast && !silent) showToast(msgPadrao, 'erro')
    if (throwOnError) throw error
    return { ok: false, status: res.status, data: null, error, erro: msgPadrao }
  }

  return { ok: true, status: res.status, data }
}

/** Alias semântico para chamadas à API interna */
export const apiFetch = fetchJson
