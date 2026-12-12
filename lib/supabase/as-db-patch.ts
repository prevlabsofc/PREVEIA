import type { Database } from '@/lib/supabase/database.types'

/**
 * Converte um patch dinâmico (`Record<string, unknown>`) para o tipo
 * `Update` da tabela no schema gerado.
 *
 * Motivo legítimo (não é atalho para esconder coluna errada):
 * - formulários e APIs montam o objeto em runtime (chaves opcionais);
 * - o client tipado exige `Tables[...]['Update']`, não `Record`;
 * - quem chama deve **filtrar** chaves inválidas antes (ex.: `delete payload.tutorial_passo`).
 *
 * Não usar para “empurrar” colunas ausentes do schema — isso falha em runtime (42703).
 */
export function asDbPatch<T extends keyof Database['public']['Tables']>(
  patch: Record<string, unknown>,
): Database['public']['Tables'][T]['Update'] {
  return patch as Database['public']['Tables'][T]['Update']
}

/** Cast seguro de rows satélite / select dinâmico. */
export function asRows<T>(data: unknown): T {
  return data as T
}
