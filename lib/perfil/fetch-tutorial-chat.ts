import type { SupabaseClient } from '@supabase/supabase-js'
import { isUndefinedColumnError } from '@/lib/supabase/query-errors'

const LS_PREFIX = 'marple:tutorial_chat_concluido:'

export function tutorialChatLocalKey(lawyerId: string) {
  return `${LS_PREFIX}${lawyerId}`
}

export function readTutorialChatLocal(lawyerId: string): boolean {
  try {
    return localStorage.getItem(tutorialChatLocalKey(lawyerId)) === '1'
  } catch {
    return false
  }
}

export function writeTutorialChatLocal(lawyerId: string, done: boolean) {
  try {
    if (done) localStorage.setItem(tutorialChatLocalKey(lawyerId), '1')
    else localStorage.removeItem(tutorialChatLocalKey(lawyerId))
  } catch {
    /* localStorage indisponível */
  }
}

/**
 * Lê `tutorial_chat_concluido` em query isolada.
 * Soft-fail se a coluna não existir; fallback localStorage.
 */
export async function fetchTutorialChatConcluido(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, 'public', any>,
  lawyerId: string,
): Promise<boolean | null> {
  try {
    const { data, error } = await supabase
      .from('lawyers')
      .select('tutorial_chat_concluido')
      .eq('id', lawyerId)
      .maybeSingle()

    if (error) {
      if (isUndefinedColumnError(error)) {
        return readTutorialChatLocal(lawyerId) ? true : null
      }
      console.warn('[perfil] tutorial_chat_concluido:', error.message)
      return readTutorialChatLocal(lawyerId) ? true : null
    }

    const row = data as { tutorial_chat_concluido?: boolean | null } | null
    if (row?.tutorial_chat_concluido === true) {
      writeTutorialChatLocal(lawyerId, true)
      return true
    }
    if (readTutorialChatLocal(lawyerId)) return true
    return row?.tutorial_chat_concluido === false ? false : null
  } catch (e) {
    console.warn('[perfil] tutorial_chat_concluido exception:', e)
    return readTutorialChatLocal(lawyerId) ? true : null
  }
}
