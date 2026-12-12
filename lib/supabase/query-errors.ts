/**
 * Detecção e log único de erros PostgREST/Postgres de coluna inexistente
 * (HTTP 400 / SQLSTATE 42703). Evita retries em loop no dashboard/listagens.
 */

type ErrLike = {
  code?: string | null
  message?: string | null
  details?: string | null
  hint?: string | null
  status?: number | null
}

const loggedKeys = new Set<string>()

export function isUndefinedColumnError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as ErrLike
  const code = String(e.code || '')
  const msg = `${e.message || ''} ${e.details || ''} ${e.hint || ''}`
  if (code === '42703') return true
  if (e.status === 400 && /column|does not exist|schema cache/i.test(msg)) return true
  return /42703|undefined_column|column .* does not exist|Could not find the .* column/i.test(
    msg,
  )
}

/**
 * Loga no máximo uma vez por chave (ex.: "dashboard.documents").
 * Não faz retry — o caller deve tratar o erro como terminal.
 */
export function logUndefinedColumnOnce(chave: string, err: unknown): void {
  if (loggedKeys.has(chave)) return
  loggedKeys.add(chave)
  const e = (err && typeof err === 'object' ? err : {}) as ErrLike
  const msg = e.message || String(err)
  console.error(
    `[supabase] coluna inexistente (${chave}) — sem retry:`,
    msg,
  )
}

/** Testes / hot-reload: permite limpar o set. */
export function __resetUndefinedColumnLogForTests(): void {
  loggedKeys.clear()
}
