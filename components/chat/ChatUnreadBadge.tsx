'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'

/**
 * Badge de mensagens não lidas para o item "Chat Interno" no menu lateral.
 * Carrega o total via RPC e atualiza em tempo real via Supabase Realtime.
 */
export function ChatUnreadBadge() {
  const [count, setCount] = useState(0)
  const [meId, setMeId] = useState<string | null>(null)
  const meIdRef = useRef<string | null>(null)

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  const recarregar = useCallback(async () => {
    const { data } = await supabase.rpc('chat_unread_total')
    setCount(typeof data === 'number' ? data : 0)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Inicialização: busca usuário + contagem
  useEffect(() => {
    let cancelado = false
    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelado) return
      meIdRef.current = user.id
      setMeId(user.id)
      const { data } = await supabase.rpc('chat_unread_total')
      if (!cancelado) setCount(typeof data === 'number' ? data : 0)
    }
    init()
    return () => { cancelado = true }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Realtime: recalcula quando chega nova mensagem ou leitura é atualizada
  useEffect(() => {
    if (!meId) return
    const channel = supabase
      .channel(`chat_badge_${meId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages' },
        (payload) => {
          // Só recalcula se não foi o próprio usuário quem enviou
          if (payload.new?.sender_id !== meIdRef.current) {
            recarregar()
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'chat_reads' },
        recarregar
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [meId, recarregar]) // eslint-disable-line react-hooks/exhaustive-deps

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
