/**
 * Contador de queries por tabela (só em development).
 * Usado para validar loops: console.count `[db] <tabela>`.
 */

const DEV =
  typeof process !== 'undefined' && process.env.NODE_ENV === 'development'

export function countDbTable(
  table: string,
  op: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select',
) {
  if (!DEV || typeof console === 'undefined' || typeof console.count !== 'function') return
  console.count(`[db] ${table}:${op}`)
}

/**
 * Envolve o client browser uma vez para contar .from(table).
 * Mutação in-place — não use o retorno tipado (preserva genéricos do Supabase).
 */
export function wrapSupabaseWithQueryCounter(client: {
  from: (table: string) => unknown
  __dbCounterWrapped?: boolean
}): void {
  if (!DEV || typeof window === 'undefined') return
  if (client.__dbCounterWrapped) return
  client.__dbCounterWrapped = true
  const originalFrom = client.from.bind(client)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ;(client as any).from = (table: string) => {
    countDbTable(table, 'select')
    const builder = originalFrom(table) as Record<string, unknown>
    for (const op of ['insert', 'update', 'delete', 'upsert'] as const) {
      const fn = builder[op]
      if (typeof fn !== 'function') continue
      builder[op] = (...args: unknown[]) => {
        countDbTable(table, op)
        return (fn as (...a: unknown[]) => unknown).apply(builder, args)
      }
    }
    return builder
  }
}
