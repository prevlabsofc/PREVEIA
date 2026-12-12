/**
 * Contador local de não lidas do chat — evita polling da RPC chat_unread_total.
 */

import { getBrowserSupabase } from '@/lib/supabase/client'
import { obterConversaAtivaAtual } from '@/lib/chat-presence'

type Listener = () => void

let total = 0
let meId: string | null = null
let lastRpcSync = 0
const listeners = new Set<Listener>()
const RESYNC_MIN_MS = 60_000

function notify() {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      // ignore
    }
  }
}

export function getChatUnreadTotal() {
  return total
}

export function subscribeChatUnreadTotal(onChange: Listener): () => void {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}

export function setChatUnreadMeId(userId: string | null) {
  meId = userId
}

/** Carga inicial ou re-sincronização (respeita throttle de 60s se não forçado). */
export async function syncChatUnreadFromRpc(force = false): Promise<number> {
  const now = Date.now()
  if (!force && now - lastRpcSync < RESYNC_MIN_MS) return total
  const supabase = getBrowserSupabase()
  const { data } = await supabase.rpc('chat_unread_total')
  total = typeof data === 'number' ? data : 0
  lastRpcSync = now
  notify()
  return total
}

export function onChatBroadcastNovaMsg(senderId: string | undefined, conversationId: string) {
  if (!senderId || !meId) return
  if (senderId === meId) return
  const ativa = obterConversaAtivaAtual()
  if (ativa === conversationId) return
  total = Math.max(0, total + 1)
  notify()
}

/** Abrir conversa / marcar lida: zera o trecho contabilizado no badge. */
export function onChatConversationOpened(prevUnreadInConv = 0) {
  if (prevUnreadInConv > 0) {
    total = Math.max(0, total - prevUnreadInConv)
  } else {
    total = 0
  }
  lastRpcSync = Date.now()
  notify()
}

export function resetChatUnreadLocal() {
  total = 0
  notify()
}