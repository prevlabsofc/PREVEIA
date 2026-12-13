'use client'

import { useEffect, useRef, useCallback } from 'react'
import { turnstileSiteKey } from '@/lib/seguranca/turnstile-public'

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string
          callback: (token: string) => void
          'expired-callback'?: () => void
          'error-callback'?: () => void
          theme?: 'light' | 'dark' | 'auto'
        },
      ) => string
      reset: (widgetId?: string) => void
      remove: (widgetId?: string) => void
    }
  }
}

type Props = {
  onToken: (token: string | null) => void
  theme?: 'light' | 'dark' | 'auto'
  className?: string
}

export function TurnstileWidget({ onToken, theme = 'auto', className }: Props) {
  const siteKey = turnstileSiteKey()
  const ref = useRef<HTMLDivElement>(null)
  const widgetId = useRef<string | null>(null)
  const onTokenRef = useRef(onToken)
  onTokenRef.current = onToken

  const render = useCallback(() => {
    if (!siteKey || !ref.current || !window.turnstile) return
    if (widgetId.current) {
      try {
        window.turnstile.remove(widgetId.current)
      } catch {
        /* ignore */
      }
      widgetId.current = null
    }
    widgetId.current = window.turnstile.render(ref.current, {
      sitekey: siteKey,
      theme,
      callback: (token) => onTokenRef.current(token),
      'expired-callback': () => onTokenRef.current(null),
      'error-callback': () => onTokenRef.current(null),
    })
  }, [siteKey, theme])

  useEffect(() => {
    if (!siteKey) return

    const existing = document.querySelector(
      'script[data-turnstile="1"]',
    ) as HTMLScriptElement | null

    if (window.turnstile) {
      render()
      return
    }

    const script =
      existing ||
      Object.assign(document.createElement('script'), {
        src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
        async: true,
        defer: true,
      })
    script.dataset.turnstile = '1'
    script.addEventListener('load', render)
    if (!existing) document.head.appendChild(script)

    return () => {
      script.removeEventListener('load', render)
      if (widgetId.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetId.current)
        } catch {
          /* ignore */
        }
      }
    }
  }, [siteKey, render])

  if (!siteKey) return null

  return <div ref={ref} className={className} />
}
