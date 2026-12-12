'use client'

import { useEffect, useState } from 'react'
import { CHAT_UNREAD_REFRESH_EVENT } from '@/lib/chat-unread-events'
import {
  getChatUnreadTotal,
  onChatConversationOpened,
  subscribeChatUnreadTotal,
  syncChatUnreadFromRpc,
} from '@/lib/chat-unread-counter'
import { subscribeChatUnreadBadge } from '@/lib/chat-unread-realtime'
import { useAuth } from '@/components/auth/AuthProvider'
import { useLawyerProfile } from '@/components/perfil/LawyerProfileProvider'

/**
 * Badge de mensagens não lidas para o item "Chat Interno" no menu lateral.
 * RPC 1× ao montar; depois broadcast + re-sync ao foco (máx. 1×/60s).
 */
export function ChatUnreadBadge() {
  const { user, ready: authReady } = useAuth()
  const { lawyer } = useLawyerProfile()
  const [count, setCount] = useState(0)
  const meId = user?.id ?? null
  const officeId = lawyer?.office_id ?? null

  useEffect(() => {
    const bump = () => setCount(getChatUnreadTotal())
    const unsubStore = subscribeChatUnreadTotal(bump)
    return () => unsubStore()
  }, [])

  useEffect(() => {
    if (!authReady || !meId) return
    const unsub = subscribeChatUnreadBadge(meId, () => {
      setCount(getChatUnreadTotal())
    }, officeId)

    function onLocalRefresh() {
      onChatConversationOpened()
      setCount(getChatUnreadTotal())
    }
    window.addEventListener(CHAT_UNREAD_REFRESH_EVENT, onLocalRefresh)

    function onVisibility() {
      if (document.visibilityState !== 'visible') return
      void syncChatUnreadFromRpc(false).then(() => setCount(getChatUnreadTotal()))
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      unsub()
      window.removeEventListener(CHAT_UNREAD_REFRESH_EVENT, onLocalRefresh)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [authReady, meId, officeId])

  if (count === 0) return null

  return (
    <span
      className="ml-auto inline-flex items-center justify-center rounded-full text-[9px] font-bold"
      style={{
        minWidth: 18,
        height: 18,
        padding: '0 4px',
        background: '#3B82F6',
        color: '#fff',
        lineHeight: 1,
      }}
      aria-label={`${count} mensagens não lidas`}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}