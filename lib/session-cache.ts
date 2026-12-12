/**
 * Cache de sessão para dados comuns (perfil/escritório/plano/consumo/membros).
 * Evita refetch em todo componente; revalida a cada poucos minutos.
 * Consumo: no máximo 1× por minuto (exceto refresh forçado após petição/mensagem).
 */

type CacheEntry<T> = {
  data: T
  at: number
  promise?: Promise<T>
}

const store = new Map<string, CacheEntry<unknown>>()

const TTL_DEFAULT_MS = 3 * 60_000
const TTL_CONSUMO_MS = 60_000

function agora() {
  return Date.now()
}

export function sessionCacheGet<T>(key: string, maxAgeMs = TTL_DEFAULT_MS): T | null {
  const e = store.get(key) as CacheEntry<T> | undefined
  if (!e) return null
  if (agora() - e.at > maxAgeMs) return null
  return e.data
}

export function sessionCacheSet<T>(key: string, data: T): T {
  store.set(key, { data, at: agora() })
  return data
}

export function sessionCacheInvalidate(prefixOrKey?: string) {
  if (!prefixOrKey) {
    store.clear()
    return
  }
  for (const k of Array.from(store.keys())) {
    if (k === prefixOrKey || k.startsWith(prefixOrKey)) store.delete(k)
  }
}

/** Deduplica fetches concorrentes e respeita TTL. */
export async function sessionCacheFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  opts?: { ttlMs?: number; force?: boolean },
): Promise<T> {
  const ttl = opts?.ttlMs ?? TTL_DEFAULT_MS
  if (!opts?.force) {
    const hit = sessionCacheGet<T>(key, ttl)
    if (hit != null) return hit
  }

  const existing = store.get(key) as CacheEntry<T> | undefined
  if (existing?.promise) return existing.promise

  const promise = (async () => {
    try {
      const data = await fetcher()
      sessionCacheSet(key, data)
      return data
    } finally {
      const cur = store.get(key) as CacheEntry<T> | undefined
      if (cur) delete cur.promise
    }
  })()

  store.set(key, {
    data: (existing?.data as T) ?? (null as T),
    at: existing?.at ?? 0,
    promise,
  })
  return promise
}

export const SESSION_CACHE_KEYS = {
  consumo: (officeId?: string | null) => `consumo:${officeId || 'default'}`,
  perfil: (userId: string) => `perfil:${userId}`,
  membros: (scopeKey: string) => `membros:${scopeKey}`,
  plano: (officeId?: string | null) => `plano:${officeId || 'default'}`,
} as const

export const CONSUMO_TTL_MS = TTL_CONSUMO_MS
export const SESSION_TTL_MS = TTL_DEFAULT_MS

type ConsumoPayload = Record<string, unknown> & {
  indisponivel?: boolean
  usado?: number
  limite?: number
  ilimitado?: boolean
  plan?: string
  peticoes?: { usado?: number; limite?: number }
}

let lastConsumoAt = 0
let consumoInflight: Promise<ConsumoPayload | null> | null = null

/**
 * Busca /api/consumo no máximo 1×/min (por office), com dedupe de inflight.
 * force=true após gerar petição/mensagem.
 */
export async function fetchConsumoCached(opts?: {
  officeId?: string | null
  force?: boolean
  headers?: HeadersInit
}): Promise<ConsumoPayload | null> {
  const officeId = opts?.officeId || null
  const key = SESSION_CACHE_KEYS.consumo(officeId)
  const now = agora()

  if (!opts?.force) {
    const hit = sessionCacheGet<ConsumoPayload>(key, CONSUMO_TTL_MS)
    if (hit) return hit
    if (consumoInflight && now - lastConsumoAt < CONSUMO_TTL_MS) {
      return consumoInflight
    }
  }

  if (consumoInflight && !opts?.force) return consumoInflight

  lastConsumoAt = now
  consumoInflight = (async () => {
    try {
      const headers: Record<string, string> = {
        ...(opts?.headers as Record<string, string> | undefined),
      }
      if (officeId) headers['x-office-id'] = officeId
      const res = await fetch('/api/consumo', { headers })
      if (!res.ok) return null
      const data = (await res.json()) as ConsumoPayload
      if (!data?.indisponivel) sessionCacheSet(key, data)
      return data
    } catch {
      return null
    } finally {
      consumoInflight = null
    }
  })()

  return consumoInflight
}

export function invalidateConsumoCache() {
  sessionCacheInvalidate('consumo:')
  lastConsumoAt = 0
}
