'use client'

/**
 * Hook React: reusa canal Realtime pelo nome (ref-count via channel-manager).
 * Dependências devem ser primitivas (ids), nunca objetos recriados a cada render.
 */

import { useEffect, useRef } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { getBrowserSupabase } from '@/lib/supabase/client'
import {
  acquireChannel,
  pauseAllManagedChannels,
  resumeAllManagedChannels,
} from '@/lib/realtime/channel-manager'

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
 * @param channelName — estável (ex.: `chat_office_${officeId}`)
 * @param setup — registra `.on(...)`; chamado na criação e ao retomar após pause
 * @param enabled — se false, não adquire canal
 */
export function useChannel(
  channelName: string | null,
  setup: (channel: RealtimeChannel) => RealtimeChannel,
  enabled = true,
) {
  const setupRef = useRef(setup)
  setupRef.current = setup

  useEffect(() => {
    ensureVisibilityBridge()
    if (!enabled || !channelName) return

    const supabase = getBrowserSupabase()
    const { release } = acquireChannel(
      channelName,
      (ch) => setupRef.current(ch),
      supabase,
    )

    return () => {
      release()
    }
    // setup intencionalmente via ref — deps só nome/enabled
  }, [channelName, enabled])
}
