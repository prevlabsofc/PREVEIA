'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export const LOADING_GATE_MS = 8_000

type Options = {
  /** true enquanto a carga ainda não terminou. */
  loading: boolean
  timeoutMs?: number
  /** Chamado ao estourar o timeout (opcional). */
  onTimeout?: () => void
}

/**
 * Evita spinner eterno: após `timeoutMs` (padrão 8s) sinaliza timedOut.
 * Reset quando `loading` volta a true.
 */
export function useLoadingGate({
  loading,
  timeoutMs = LOADING_GATE_MS,
  onTimeout,
}: Options): { timedOut: boolean; reset: () => void } {
  const [timedOut, setTimedOut] = useState(false)
  const onTimeoutRef = useRef(onTimeout)
  onTimeoutRef.current = onTimeout

  const reset = useCallback(() => setTimedOut(false), [])

  useEffect(() => {
    if (!loading) {
      setTimedOut(false)
      return
    }
    setTimedOut(false)
    const id = window.setTimeout(() => {
      setTimedOut(true)
      onTimeoutRef.current?.()
    }, timeoutMs)
    return () => window.clearTimeout(id)
  }, [loading, timeoutMs])

  return { timedOut, reset }
}
