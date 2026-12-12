/**
 * Fetch de /api/consumo com:
 * - cache 1 min (session-cache)
 * - máx. 2 tentativas em falha (evita loop)
 * - force após petição/mensagem via reset + invalidate
 */

import { fetchJson, type FetchJsonOptions, type FetchJsonResult } from '@/lib/http'
import {
  CONSUMO_TTL_MS,
  SESSION_CACHE_KEYS,
  invalidateConsumoCache,
  sessionCacheGet,
  sessionCacheSet,
} from '@/lib/session-cache'

export type ConsumoApiPayload = Record<string, unknown> & {
  indisponivel?: boolean
  motivoCurto?: string
  erro?: string
  isSuperAdmin?: boolean
  ilimitado?: boolean
  plan?: string
  planNome?: string
  usado?: number
  limite?: number
  peticoes?: { usado: number; limite: number }
}

const MAX_TENTATIVAS = 2

/** Contadores por chave (ex.: 'sidebar', 'layout') — máx. 2 falhas. */
const tentativasPorChave = new Map<string, number>()

let inflight: Promise<FetchJsonResult<ConsumoApiPayload>> | null = null

export function resetConsumoTentativas(chave = 'default') {
  tentativasPorChave.delete(chave)
}

export function consumoDeveParar(chave = 'default'): boolean {
  return (tentativasPorChave.get(chave) || 0) >= MAX_TENTATIVAS
}

export async function fetchConsumoComLimite(
  chave: string,
  options: FetchJsonOptions & { force?: boolean; officeId?: string | null } = {},
): Promise<FetchJsonResult<ConsumoApiPayload> | null> {
  if (consumoDeveParar(chave)) return null

  const { force, officeId, ...fetchOpts } = options
  const cacheKey = SESSION_CACHE_KEYS.consumo(officeId)

  if (!force) {
    const hit = sessionCacheGet<FetchJsonResult<ConsumoApiPayload>>(cacheKey, CONSUMO_TTL_MS)
    if (hit && hit.ok && !hit.data?.indisponivel) {
      tentativasPorChave.set(chave, 0)
      return hit
    }
  }

  if (inflight && !force) {
    const shared = await inflight
    const indisponivelShared =
      !shared.ok || Boolean(shared.data?.indisponivel === true)
    if (indisponivelShared) {
      const n = (tentativasPorChave.get(chave) || 0) + 1
      tentativasPorChave.set(chave, n)
    } else {
      tentativasPorChave.set(chave, 0)
    }
    return shared
  }

  inflight = fetchJson<ConsumoApiPayload>('/api/consumo', {
    toast: false,
    friendlyError: 'Não foi possível carregar o consumo.',
    ...fetchOpts,
  }).finally(() => {
    inflight = null
  })

  const result = await inflight

  const indisponivel =
    !result.ok ||
    Boolean(result.data && (result.data as ConsumoApiPayload).indisponivel === true)

  if (indisponivel) {
    const n = (tentativasPorChave.get(chave) || 0) + 1
    tentativasPorChave.set(chave, n)
    // Backoff simples antes da 2ª tentativa (evita rajada em 4xx/5xx)
    if (n < MAX_TENTATIVAS) {
      await new Promise((r) => setTimeout(r, 400 * n))
    }
    return result
  }

  tentativasPorChave.set(chave, 0)
  sessionCacheSet(cacheKey, result)
  return result
}

export function limparCacheConsumo() {
  invalidateConsumoCache()
  tentativasPorChave.clear()
}
