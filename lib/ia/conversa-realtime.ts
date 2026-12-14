/**
 * Realtime da conversa Marple IA: Presence (quem está vendo) + Broadcast (mensagens).
 */

import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js'
import { acquireChannel } from '@/lib/realtime/channel-manager'
import type { IaMessage } from '@/lib/ia-message'

export const IA_BC = {
  MENSAGENS: 'ia_mensagens',
  META: 'ia_meta',
} as const

export type IaPresencePeer = {
  user_id: string
  name?: string | null
  selfie_url?: string | null
  online_at?: string
}

export type IaMensagensPayload = {
  conversa_id: string
  messages: IaMessage[]
  updated_at?: string
  by_user_id?: string
}

export function canalIaConversa(conversaId: string) {
  return `ia_conversa_${conversaId}`
}

const canaisAtivos = new Map<string, RealtimeChannel>()

export function iniciarRealtimeConversaIa(opts: {
  db: SupabaseClient
  conversaId: string
  userId: string
  name?: string | null
  selfieUrl?: string | null
  onMensagens?: (payload: IaMensagensPayload) => void
  onPresence?: (peers: IaPresencePeer[]) => void
}): () => void {
  const { db, conversaId, userId } = opts
  let cancelled = false
  const channelName = canalIaConversa(conversaId)

  const syncPresence = (channel: RealtimeChannel) => {
    if (cancelled || !opts.onPresence) return
    const state = channel.presenceState() as Record<string, IaPresencePeer[]>
    const peers: IaPresencePeer[] = []
    for (const key of Object.keys(state)) {
      const arr = state[key]
      if (!arr?.length) continue
      const p = arr[0]
      if (p?.user_id && p.user_id !== userId) peers.push(p)
    }
    opts.onPresence(peers)
  }

  const onStatus = (status: string, ch: RealtimeChannel) => {
    if (cancelled || status !== 'SUBSCRIBED') return
    void ch
      .track({
        user_id: userId,
        name: opts.name ?? null,
        selfie_url: opts.selfieUrl ?? null,
        online_at: new Date().toISOString(),
      })
      .catch(() => {
        /* best-effort */
      })
  }

  const { channel, release } = acquireChannel(
    channelName,
    (ch) =>
      ch
        .on('broadcast', { event: IA_BC.MENSAGENS }, ({ payload }) => {
          if (cancelled || !opts.onMensagens) return
          const p = payload as IaMensagensPayload
          if (!p || p.conversa_id !== conversaId) return
          if (p.by_user_id === userId) return
          opts.onMensagens(p)
        })
        .on('presence', { event: 'sync' }, () => syncPresence(ch)),
    {
      supabase: db,
      options: { config: { presence: { key: userId } } },
      onStatus,
    },
  )

  canaisAtivos.set(conversaId, channel)

  return () => {
    cancelled = true
    if (canaisAtivos.get(conversaId) === channel) canaisAtivos.delete(conversaId)
    void channel.untrack().catch(() => {
      /* ignore */
    })
    release()
  }
}

export async function broadcastMensagensIa(
  conversaId: string,
  payload: Omit<IaMensagensPayload, 'conversa_id'>,
): Promise<void> {
  const channel = canaisAtivos.get(conversaId)
  if (!channel) return
  try {
    await channel.send({
      type: 'broadcast',
      event: IA_BC.MENSAGENS,
      payload: { ...payload, conversa_id: conversaId },
    })
  } catch {
    /* ignore */
  }
}
