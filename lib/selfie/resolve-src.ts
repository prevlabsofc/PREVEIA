import type { SupabaseClient } from '@supabase/supabase-js'
import {
  pathSelfieNoBucket,
  resolverSelfieUrlParaExibicao,
} from '@/lib/selfie/upload'

/** Cache em memória: path/URL crua → URL assinada (TTL). */
const signedCache = new Map<string, { url: string; exp: number }>()

const CACHE_TTL_MS = 60 * 60 * 1000 // 1h (URL assinada dura 7d)

/**
 * True quando o valor não pode ir direto em <img src> —
 * path de storage (`uuid/selfie.jpg`) ou URL do bucket selfies.
 */
export function precisaAssinarSelfieSrc(raw?: string | null): boolean {
  const v = String(raw || '').trim()
  if (!v) return false
  if (pathSelfieNoBucket(v)) return true
  // Path relativo sem scheme (ex.: <uuid>/selfie.jpg)
  if (!/^https?:\/\//i.test(v) && !v.startsWith('blob:') && !v.startsWith('data:')) {
    return v.includes('/')
  }
  return false
}

/** Valor seguro para <img src>: http(s)/blob/data, ou null se precisa assinar. */
export function srcSelfieSeguroSincrono(raw?: string | null): string | null {
  const v = String(raw || '').trim()
  if (!v) return null
  if (precisaAssinarSelfieSrc(v)) return null
  if (
    v.startsWith('http://') ||
    v.startsWith('https://') ||
    v.startsWith('blob:') ||
    v.startsWith('data:')
  ) {
    return v
  }
  return null
}

function cacheKey(raw: string): string {
  return pathSelfieNoBucket(raw) || raw.trim()
}

/**
 * Resolve path/URL de selfie para URL assinada usável em <img>.
 * Nunca retorna path cru. Não loga a URL.
 */
export async function resolverSelfieSrc(
  supabase: SupabaseClient,
  raw?: string | null,
): Promise<string | null> {
  const v = String(raw || '').trim()
  if (!v) return null

  if (!precisaAssinarSelfieSrc(v)) {
    return srcSelfieSeguroSincrono(v)
  }

  const key = cacheKey(v)
  const hit = signedCache.get(key)
  if (hit && hit.exp > Date.now()) return hit.url

  const signed = await resolverSelfieUrlParaExibicao(supabase, v)
  if (!signed || precisaAssinarSelfieSrc(signed)) return null

  signedCache.set(key, { url: signed, exp: Date.now() + CACHE_TTL_MS })
  return signed
}
