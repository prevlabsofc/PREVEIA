/**
 * Badge de chat: 1 canal Broadcast por escritório (compartilhado), sem postgres_changes.
 */

import { getBrowserSupabase } from '@/lib/supabase/client'
import {
  acquireChannel,
  pauseAllManagedChannels,
  resumeAllManagedChannels,
} from '@/lib/realtime/channel-manager'
import {
  ChatBcEvent,
  chatOfficeChannelName,
  type ChatBcLeituraPayload,
  type ChatBcNovaMsgPayload,
} from '@/lib/realtime/chat-office-channel'
import {
  onChatBroadcastNovaMsg,
  setChatUnreadMeId,
  syncChatUnreadFromRpc,
} from '@/lib/chat-unread-counter'

type Listener = () => void

const listeners = new Set<Listener>()
let teardown: (() => void) | null = null
let officeKey: string | null = null
let visibilityWired = false

function notify() {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      // ignore
    }
  }
}

function wireVisibilityIfNeeded() {
  if (visibilityWired || typeof document === 'undefined') return
  visibilityWired = true
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      pauseAllManagedChannels()
    } else {
      resumeAllManagedChannels()
      void syncChatUnreadFromRpc(false).then(() => notify())
    }
  })
}

async function resolveOfficeId(userId: string): Promise<string | null> {
  const supabase = getBrowserSupabase()
  const { data } = await supabase
    .from('lawyers')
    .select('office_id')
    .eq('id', userId)
    .maybeSingle()
  const oid = data?.office_id as string | null | undefined
  return oid?.trim() ? oid.trim() : null
}

function ensureChannel(userId: string, officeId: string) {
  const key = `${userId}:${officeId}`
  if (teardown && officeKey === key) return
  teardown?.()
  officeKey = key
  setChatUnreadMeId(userId)
  wireVisibilityIfNeeded()

  const name = chatOfficeChannelName(officeId)

  const { release } = acquireChannel(name, (channel) =>
    channel
      .on('broadcast', { event: ChatBcEvent.NOVA_MSG }, ({ payload }) => {
        const p = payload as ChatBcNovaMsgPayload
        const msg = p?.msg as { sender_id?: string; conversation_id?: string } | undefined
        if (msg?.conversation_id) {
          onChatBroadcastNovaMsg(msg.sender_id, msg.conversation_id)
          notify()
        }
      })
      .on('broadcast', { event: ChatBcEvent.LEITURA }, ({ payload }) => {
        const p = payload as ChatBcLeituraPayload
        if (p?.user_id === userId) notify()
      }),
  )

  teardown = () => {
    release()
    officeKey = null
  }
}

function maybeStop() {
  if (listeners.size > 0) return
  teardown?.()
  teardown = null
  officeKey = null
}

/**
 * Escuta mudanças de unread (broadcast + sync ao focar). Retorna unsubscribe do listener.
 * @param officeIdHint — se vier do useLawyerProfile, evita SELECT em lawyers.
 */
export function subscribeChatUnreadBadge(
  userId: string,
  onChange: Listener,
  officeIdHint?: string | null,
): () => void {
  listeners.add(onChange)

  void (async () => {
    await syncChatUnreadFromRpc(true)
    onChange()
    const officeId =
      (officeIdHint && officeIdHint.trim()) || (await resolveOfficeId(userId))
    if (officeId) ensureChannel(userId, officeId)
  })()

  return () => {
    listeners.delete(onChange)
    maybeStop()
  }
}
