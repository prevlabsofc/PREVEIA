import type { Database } from '@/lib/supabase/database.types'

/** Converte patch dinâmico para Update tipado (sem as any). */
export function asDbPatch<T extends keyof Database['public']['Tables']>(
  patch: Record<string, unknown>,
): Database['public']['Tables'][T]['Update'] {
  return patch as Database['public']['Tables'][T]['Update']
}

/** Cast seguro de rows satélite / select dinâmico. */
export function asRows<T>(data: unknown): T {
  return data as T
}
