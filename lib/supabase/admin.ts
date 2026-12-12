import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'

export class SupabaseAdminConfigError extends Error {
  readonly codigo = 'supabase_admin_config' as const

  constructor(message: string) {
    super(message)
    this.name = 'SupabaseAdminConfigError'
  }
}

export class SupabaseAdminKeyError extends Error {
  readonly codigo = 'supabase_admin_key_invalid' as const

  constructor(message: string) {
    super(message)
    this.name = 'SupabaseAdminKeyError'
  }
}

/** Host de NEXT_PUBLIC_SUPABASE_URL — nunca logar a chave. */
export function supabaseProjectHost(
  url = process.env.NEXT_PUBLIC_SUPABASE_URL,
): string {
  if (!url?.trim()) return '(url ausente)'
  try {
    return new URL(url.trim()).host
  } catch {
    return '(url inválida)'
  }
}

export function getSupabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  if (!url) {
    throw new SupabaseAdminConfigError('NEXT_PUBLIC_SUPABASE_URL ausente')
  }
  return url
}

/**
 * Chave secreta / service role do Supabase.
 * Preferência: SUPABASE_SERVICE_ROLE_KEY → fallback SUPABASE_SECRET_KEY.
 */
export function getSupabaseServiceRoleKey(): string {
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    ''
  if (!key) {
    throw new SupabaseAdminConfigError('SUPABASE_SERVICE_ROLE_KEY ausente')
  }
  return key
}

export function isUnregisteredApiKeyError(err: unknown): boolean {
  if (!err) return false
  if (typeof err === 'string') return /unregistered\s+api\s+key/i.test(err)
  if (err instanceof Error) return /unregistered\s+api\s+key/i.test(err.message)
  if (typeof err === 'object') {
    const o = err as { message?: unknown; error?: unknown; msg?: unknown }
    const parts = [o.message, o.error, o.msg]
      .filter((v) => typeof v === 'string')
      .join(' ')
    return /unregistered\s+api\s+key/i.test(parts)
  }
  return false
}

/**
 * Loga (sem a chave) e devolve erro controlado para APIs.
 */
export function normalizeAdminSupabaseError(err: unknown): Error {
  if (err instanceof SupabaseAdminConfigError || err instanceof SupabaseAdminKeyError) {
    return err
  }

  if (isUnregisteredApiKeyError(err)) {
    console.error(
      `Chave secreta do Supabase inválida ou de outro projeto (${supabaseProjectHost()})`,
    )
    return new SupabaseAdminKeyError(
      'Chave secreta do Supabase inválida ou de outro projeto',
    )
  }

  if (err instanceof Error) return err
  if (typeof err === 'object' && err && 'message' in err) {
    const msg = String((err as { message: unknown }).message || 'Erro Supabase admin')
    return Object.assign(new Error(msg), err)
  }
  return new Error(typeof err === 'string' ? err : 'Erro Supabase admin')
}

function adminFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  return fetch(input, init).then(async (res) => {
    if (res.status === 401) {
      try {
        const body = await res.clone().text()
        if (/unregistered\s+api\s+key/i.test(body)) {
          console.error(
            `Chave secreta do Supabase inválida ou de outro projeto (${supabaseProjectHost()})`,
          )
        }
      } catch {
        // ignore parse errors
      }
    }
    return res
  })
}

/**
 * Cliente admin (service role / secret). Lança se a chave ou URL estiverem ausentes.
 */
export function createAdminClient(): SupabaseClient<Database> {
  const url = getSupabaseUrl()
  const key = getSupabaseServiceRoleKey()
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: adminFetch },
  })
}

let cached: SupabaseClient<Database> | null = null

/** Singleton lazy — preferível em handlers/webhooks. */
export function getAdminClient(): SupabaseClient<Database> {
  if (!cached) cached = createAdminClient()
  return cached
}

/**
 * Proxy lazy para `const supabaseAdmin = …` em módulo sem validar env no import
 * (evita quebrar o build quando a service role ainda não foi lida).
 */
export const supabaseAdmin: SupabaseClient<Database> = new Proxy({} as SupabaseClient<Database>, {
  get(_target, prop, receiver) {
    const client = getAdminClient()
    const value = Reflect.get(client as object, prop, receiver)
    return typeof value === 'function'
      ? (value as (...args: unknown[]) => unknown).bind(client)
      : value
  },
})

/**
 * Igual a getAdminClient (singleton), mas retorna null se a config estiver ausente
 * (útil em caminhos soft-fail como telemetria).
 */
export function tryCreateAdminClient(): SupabaseClient<Database> | null {
  try {
    return getAdminClient()
  } catch (e) {
    if (e instanceof SupabaseAdminConfigError) return null
    throw e
  }
}
