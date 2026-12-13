'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  lerCookieConsent,
  salvarCookieConsent,
} from '@/lib/cookies/consent'

export function CookieBanner() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    setVisible(lerCookieConsent() === null)
  }, [])

  if (!visible) return null

  function escolher(analytics: boolean) {
    salvarCookieConsent(analytics)
    setVisible(false)
  }

  return (
    <div
      data-testid="cookie-banner"
      className="fixed left-3 right-3 z-[90] rounded-2xl px-4 py-3 sm:left-auto sm:right-4 sm:max-w-md"
      style={{
        bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
        background: 'rgba(20, 20, 18, 0.96)',
        border: '1px solid rgba(212,175,55,0.28)',
        boxShadow: '0 12px 40px rgba(0,0,0,0.45)',
        color: 'rgba(245,240,230,0.92)',
      }}
      role="dialog"
      aria-label="Preferências de cookies"
    >
      <p className="text-xs leading-relaxed mb-3">
        Usamos cookies essenciais de sessão. Analytics (PostHog) só com o seu
        aceite.{' '}
        <Link href="/privacidade" className="underline" style={{ color: '#D4AF37' }}>
          Privacidade
        </Link>
        .
      </p>
      <div className="flex flex-wrap gap-2 justify-end">
        <button
          type="button"
          onClick={() => escolher(false)}
          className="px-3 py-1.5 rounded-lg text-[11px] font-medium"
          style={{
            background: 'transparent',
            border: '1px solid rgba(255,255,255,0.18)',
            color: 'rgba(245,240,230,0.8)',
          }}
        >
          Recusar não essenciais
        </button>
        <button
          type="button"
          onClick={() => escolher(true)}
          className="px-3 py-1.5 rounded-lg text-[11px] font-semibold"
          style={{ background: '#D4AF37', color: '#18213A' }}
        >
          Aceitar analytics
        </button>
      </div>
    </div>
  )
}
