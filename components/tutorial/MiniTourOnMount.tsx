'use client'

import { useEffect, useRef } from 'react'
import { useTour } from '@/components/tutorial/TourProvider'
import { useProfile } from '@/components/providers/ProfileProvider'
import { readMinisLocal, type MiniTourId } from '@/lib/tutorial'

type Props = {
  id: MiniTourId
  /** Atraso antes de abrir (ms). */
  delayMs?: number
  /** Se false, não dispara (ex.: página ainda carregando). */
  enabled?: boolean
}

/**
 * Dispara o mini-tour na primeira visita à área, se ainda não visto.
 * Respeita perfil + localStorage (Pular / concluir) — não reabre após dispensa.
 */
export function MiniTourOnMount({ id, delayMs = 900, enabled = true }: Props) {
  const { startMini, minis, mainOpen } = useTour()
  const { lawyer, loading, ready } = useProfile()
  const tried = useRef(false)

  useEffect(() => {
    if (!enabled || tried.current) return
    if (!ready || loading || !lawyer?.id) return
    if (mainOpen) return
    if (minis[id] || readMinisLocal(lawyer.id)[id]) {
      tried.current = true
      return
    }
    tried.current = true
    const t = window.setTimeout(() => startMini(id), delayMs)
    return () => window.clearTimeout(t)
  }, [enabled, id, delayMs, minis, mainOpen, startMini, ready, loading, lawyer?.id])

  return null
}
