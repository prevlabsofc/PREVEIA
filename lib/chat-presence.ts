/**
 * Presença na conversa aberta (Realtime Presence + 1 upsert/delete em chat_active_views).
 * O trigger de notificações consulta chat_active_views — sem heartbeat em intervalo.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { acquireChannel } from '@/lib/realtime/channel-manager'
import { chatResult } from '@/lib/chat-rls'

async function gravarViewAtiva(
  db: SupabaseClient,
  userId: string,
  conversationId: string,
) {
  chatResult(
    await db.from('chat_active_views').upsert(
      {
        user_id: userId,
        conversation_id: conversationId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,conversation_id' },
    ),
    'chat_active_views',
    'upsert',
  )
}

async function removerViewAtiva(
  db: SupabaseClient,
  userId: string,
  conversationId: string,
) {
  chatResult(
    await db
      .from('chat_active_views')
      .delete()
      .eq('user_id', userId)
      .eq('conversation_id', conversationId),
    'chat_active_views',
    'delete',
  )
}

/**
 * Presence via canal gerenciado + 1 gravação em chat_active_views ao entrar/sair.
 * Sem setInterval / heartbeat.
 */
export function iniciarPresencaConversa(
  db: SupabaseClient,
  userId: string,
  conversationId: string,
): () => void {
  let cancelled = false

  void gravarViewAtiva(db, userId, conversationId)

  const channelName = `chat_presence_${conversationId}`

  const onStatus = (status: string, ch: { track: (p: Record<string, unknown>) => Promise<unknown> }) => {
    if (cancelled || status !== 'SUBSCRIBED') return
    void ch
      .track({
        user_id: userId,
        conversation_id: conversationId,
        online_at: new Date().toISOString(),
      })
      .catch(() => {
        // best-effort
      })
  }

  const { channel, release } = acquireChannel(
    channelName,
    (ch) => ch,
    {
      supabase: db,
      options: { config: { presence: { key: userId } } },
      onStatus,
    },
  )

  return () => {
    cancelled = true
    void (async () => {
      try {
        await channel.untrack()
      } catch {
        // ignore
      }
      release()
      await removerViewAtiva(db, userId, conversationId)
    })()
  }
}

/** Evento DOM para o sininho saber qual conversa está aberta (toast skip). */
export const CHAT_ACTIVE_EVENT = 'marple:chat-active'

export function publicarConversaAtiva(conversationId: string | null) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent(CHAT_ACTIVE_EVENT, { detail: { conversationId } }),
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
