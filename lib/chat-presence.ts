/**
 * Heartbeat da conversa aberta — o trigger de chat consulta
 * chat_active_views para não criar notificação se a tela está aberta.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

const HEARTBEAT_MS = 15_000

export function iniciarPresencaConversa(
  db: SupabaseClient,
  userId: string,
  conversationId: string
): () => void {
  let cancelled = false

  async function beat() {
    if (cancelled) return
    await db.from('chat_active_views').upsert(
      {
        user_id: userId,
        conversation_id: conversationId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,conversation_id' }
    )
  }

  void beat()
  const timer = setInterval(() => void beat(), HEARTBEAT_MS)

  return () => {
    cancelled = true
    clearInterval(timer)
    void db
      .from('chat_active_views')
      .delete()
      .eq('user_id', userId)
      .eq('conversation_id', conversationId)
  }
}

/** Evento DOM para o sininho saber qual conversa está aberta (toast skip). */
export const CHAT_ACTIVE_EVENT = 'marple:chat-active'

export function publicarConversaAtiva(conversationId: string | null) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent(CHAT_ACTIVE_EVENT, { detail: { conversationId } })
  )
}

export function obterConversaAtivaAtual(): string | null {
  if (typeof window === 'undefined') return null
  return (window as unknown as { __marpleChatActive?: string | null }).__marpleChatActive ?? null
}

export function setConversaAtivaAtual(conversationId: string | null) {
  if (typeof window === 'undefined') return
  ;(window as unknown as { __marpleChatActive?: string | null }).__marpleChatActive =
    conversationId
  publicarConversaAtiva(conversationId)
}
