'use client'

import { useEffect, useRef } from 'react'
import { useTour } from '@/components/tutorial/TourProvider'
import type { MiniTourId } from '@/lib/tutorial'

type Props = {
  id: MiniTourId
  /** Atraso antes de abrir (ms). */
  delayMs?: number
  /** Se false, não dispara (ex.: página ainda carregando). */
  enabled?: boolean
}

/**
 * Dispara o mini-tour na primeira visita à área, se ainda não visto.
 */
export function MiniTourOnMount({ id, delayMs = 900, enabled = true }: Props) {
  const { startMini, minis, mainOpen } = useTour()
  const tried = useRef(false)

  useEffect(() => {
    if (!enabled || tried.current) return
    if (mainOpen) return
    if (minis[id]) return
    tried.current = true
    const t = window.setTimeout(() => startMini(id), delayMs)
    return () => window.clearTimeout(t)
  }, [enabled, id, delayMs, minis, mainOpen, startMini])

  return null
}
