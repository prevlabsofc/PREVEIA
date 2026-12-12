import type { SupabaseClient, User } from '@supabase/supabase-js'
import { SESSION_LAWYER_SELECT } from '@/lib/perfil/session-lawyer-select'
import { isUndefinedColumnError } from '@/lib/supabase/query-errors'

/** Select sem colunas novas até a migration ser aplicada no Dashboard. */
const SESSION_LAWYER_SELECT_LEGACY = SESSION_LAWYER_SELECT.split(', ')
  .filter((c) => c !== 'tutorial_chat_concluido')
  .join(', ')

/**
 * Busca o perfil em `lawyers` do usuário autenticado.
 * Usa maybeSingle (evita PGRST116 de .single() com 0 ou >1 rows).
 * Fallback por e-mail quando o id bate no auth mas a linha ainda não sincronizou.
 * Colunas explícitas — sem select('*').
 */
export async function fetchOwnLawyerProfile(
  // Aceita cliente tipado com Database (schema genérico diverge entre versões do supabase-js).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, 'public', any>,
  user: Pick<User, 'id' | 'email'>,
): Promise<{ data: Record<string, unknown> | null; error: { message: string; code?: string } | null }> {
  let selectCols = SESSION_LAWYER_SELECT
  let byId = await supabase
    .from('lawyers')
    .select(selectCols)
    .eq('id', user.id)
    .maybeSingle()

  if (byId.error && isUndefinedColumnError(byId.error)) {
    selectCols = SESSION_LAWYER_SELECT_LEGACY
    byId = await supabase
      .from('lawyers')
      .select(selectCols)
      .eq('id', user.id)
      .maybeSingle()
  }

  if (byId.data) {
    return { data: byId.data as unknown as Record<string, unknown>, error: null }
  }

  if (byId.error && byId.error.code !== 'PGRST116') {
    console.error('lawyers query (by id):', byId.error.message, byId.error)
  }

  const email = user.email?.trim()
  if (!email) {
    return {
      data: null,
      error: byId.error ? { message: byId.error.message, code: byId.error.code } : null,
    }
  }

  const byEmail = await supabase
    .from('lawyers')
    .select(selectCols)
    .ilike('email', email)
    .maybeSingle()

  if (byEmail.data) {
    console.warn('lawyers query: perfil encontrado por e-mail, não por id', {
      authId: user.id,
      lawyerId: (byEmail.data as { id?: string }).id,
    })
    return { data: byEmail.data as unknown as Record<string, unknown>, error: null }
  }

  if (byEmail.error && byEmail.error.code !== 'PGRST116') {
    console.error('lawyers query (by email):', byEmail.error.message, byEmail.error)
  }

  return {
    data: null,
    error:
      byId.error || byEmail.error
        ? { message: (byId.error || byEmail.error)!.message, code: (byId.error || byEmail.error)?.code }
        : null,
  }
}
