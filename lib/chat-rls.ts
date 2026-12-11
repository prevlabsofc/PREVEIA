'use client'

/**
 * Helper de diagnóstico RLS do Chat Interno.
 * Log técnico no console; a UI continua com mensagens amigáveis.
 */

export type ErroSupabaseLike = {
  code?: string
  message?: string
  details?: string
  hint?: string
} | null

export type ChatTabela =
  | 'chat_messages'
  | 'chat_user_prefs'
  | 'chat_reads'
  | 'chat_conversations'
  | 'chat_conversation_members'
  | 'chat_active_views'
  | 'chat_escritorio'
  | 'storage'
  | 'rpc'

export type ChatOperacao =
  | 'select'
  | 'insert'
  | 'update'
  | 'delete'
  | 'upsert'
  | 'rpc'
  | string

function pareceRls(error: ErroSupabaseLike): boolean {
  if (!error) return false
  if (error.code === '42501') return true
  const msg = `${error.message || ''} ${error.details || ''} ${error.hint || ''}`.toLowerCase()
  return (
    msg.includes('permission') ||
    msg.includes('rls') ||
    msg.includes('policy') ||
    msg.includes('row-level security') ||
    msg.includes('sem permissão')
  )
}

/** Loga no console quando RLS/permissão bloqueia a operação. */
export function logChatRls(
  error: ErroSupabaseLike,
  tabela: ChatTabela | string,
  operacao: ChatOperacao
): void {
  if (!pareceRls(error)) return
  if (typeof console === 'undefined') return
  console.error(`[chat] RLS bloqueou: ${tabela} ${operacao}`, error?.code || '', error?.message || '')
}

/**
 * Envolve o resultado de uma chamada Supabase: se RLS bloqueou, loga e devolve o mesmo shape.
 */
export function chatResult<T extends { error: ErroSupabaseLike }>(
  result: T,
  tabela: ChatTabela | string,
  operacao: ChatOperacao
): T {
  if (result?.error) logChatRls(result.error, tabela, operacao)
  return result
}

/** Mensagens amigáveis — sem termos técnicos (RLS, códigos, etc.). */
export function erroChatAmigavel(error: ErroSupabaseLike, fallback: string): string {
  if (!error) return fallback
  logChatRls(error, 'rpc', 'erro')
  if (typeof console !== 'undefined' && !pareceRls(error)) {
    console.error('[chat]', fallback, error.code || '', error.message || error)
  }
  if (error.code === 'PGRST205' || error.code === '42P01')
    return 'Não foi possível concluir. Tente novamente em instantes.'
  if (error.code === 'PGRST202' || error.message?.includes('Could not find the function'))
    return 'Não foi possível concluir. Tente novamente em instantes.'
  if (pareceRls(error)) return 'Você não tem permissão para esta ação.'
  return fallback
}
