'use client'

import { useEffect, useState } from 'react'

/** Conta de 0 até `value` na primeira montagem (ou quando value muda de 0→N). */
export function useCountUp(value: number, durationMs = 700): number {
  const [display, setDisplay] = useState(0)

  useEffect(() => {
    const target = Math.max(0, Math.round(value))
    if (target === 0) {
      setDisplay(0)
      return
    }

    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs)
      // easeOutCubic
      const eased = 1 - Math.pow(1 - t, 3)
      setDisplay(Math.round(eased * target))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, durationMs])

  return display
}
