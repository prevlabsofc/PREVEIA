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
import { subscribeBrowserAuth } from '@/lib/auth/browser-auth'

/**
 * Badge de mensagens não lidas para o item "Chat Interno" no menu lateral.
 */
export function ChatUnreadBadge() {
  const [count, setCount] = useState(0)
  const [meId, setMeId] = useState<string | null>(null)

  useEffect(() => {
    return subscribeBrowserAuth((user) => {
      setMeId(user?.id ?? null)
    })
  }, [])

  useEffect(() => {
    const bump = () => setCount(getChatUnreadTotal())
    const unsubStore = subscribeChatUnreadTotal(bump)
    return () => unsubStore()
  }, [])

  useEffect(() => {
    if (!meId) return
    const unsub = subscribeChatUnreadBadge(meId, () => {
      setCount(getChatUnreadTotal())
    })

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
  }, [meId])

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