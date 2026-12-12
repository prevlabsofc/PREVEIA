'use client'

/**
 * Hook React: reusa canal Realtime pelo nome (ref-count via channel-manager).
 * Dependências devem ser primitivas (ids), nunca objetos recriados a cada render.
 */

import { useEffect, useRef } from 'react'
import type {
  RealtimeChannel,
  RealtimeChannelOptions,
} from '@supabase/supabase-js'
import { getBrowserSupabase } from '@/lib/supabase/client'
import {
  acquireChannel,
  pauseAllManagedChannels,
  resumeAllManagedChannels,
  sendBroadcast,
  getManagedChannelCount,
} from '@/lib/realtime/channel-manager'
import {
  ChatBcEvent,
  chatOfficeChannelName,
  emitChatOfficeBroadcast,
} from '@/lib/realtime/chat-office-channel'

let visibilityWired = false

function ensureVisibilityBridge() {
  if (visibilityWired || typeof document === 'undefined') return
  visibilityWired = true

  const onVis = () => {
    if (document.visibilityState === 'hidden') {
      pauseAllManagedChannels()
    } else {
      resumeAllManagedChannels()
    }
  }
  document.addEventListener('visibilitychange', onVis)
}

/**
 * @param channelName — estável (ex.: `chat_bc_office_${officeId}`)
 * @param setup — registra `.on(...)`; chamado na criação e ao retomar após pause
 * @param enabled — se false, não adquire canal
 * @param options — ex.: `{ config: { presence: { key } } }`
 */
export function useChannel(
  channelName: string | null,
  setup: (channel: RealtimeChannel) => RealtimeChannel,
  enabled = true,
  options?: RealtimeChannelOptions,
) {
  const setupRef = useRef(setup)
  setupRef.current = setup
  const optionsRef = useRef(options)
  optionsRef.current = options

  useEffect(() => {
    ensureVisibilityBridge()
    if (!enabled || !channelName) return

    const supabase = getBrowserSupabase()
    const stableSetup: typeof setup = (ch) => setupRef.current(ch)
    const { release } = acquireChannel(channelName, stableSetup, {
      supabase,
      options: optionsRef.current,
    })

    return () => {
      release()
    }
    // setup/options via ref — deps só nome/enabled
  }, [channelName, enabled])
}

/** Canal Broadcast do chat do escritório (msgs / digitando / leituras). */
export function useChatOfficeChannel(
  officeId: string | null | undefined,
  setup: (channel: RealtimeChannel) => RealtimeChannel,
  enabled = true,
) {
  const name = officeId ? chatOfficeChannelName(officeId) : null
  useChannel(name, setup, Boolean(enabled && officeId))
}

/** 1 canal postgres_changes filtrado por lawyer_id (sininho). */
export function useNotificationsChannel(
  lawyerId: string | null | undefined,
  setup: (channel: RealtimeChannel) => RealtimeChannel,
  enabled = true,
) {
  const name = lawyerId ? `notifications_bell_${lawyerId}` : null
  useChannel(name, setup, Boolean(enabled && lawyerId))
}

/** Presence na conversa aberta (sem heartbeat no banco). */
export function useConversationPresenceChannel(
  conversationId: string | null | undefined,
  userId: string | null | undefined,
  setup: (channel: RealtimeChannel) => RealtimeChannel,
  enabled = true,
) {
  const name =
    conversationId && userId ? `chat_presence_${conversationId}` : null
  useChannel(
    name,
    setup,
    Boolean(enabled && conversationId && userId),
    userId
      ? { config: { presence: { key: userId } } }
      : undefined,
  )
}

export {
  acquireChannel,
  pauseAllManagedChannels,
  resumeAllManagedChannels,
  sendBroadcast,
  getManagedChannelCount,
  ChatBcEvent,
  chatOfficeChannelName,
  emitChatOfficeBroadcast,
}
