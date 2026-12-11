'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { X, FileText } from 'lucide-react'

const NOTICE_KEY = 'marple_legal_notice_v2026_12_10'

interface Props {
  isLight?: boolean
}

export function LegalUpdateNotice({ isLight }: Props) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    try {
      const visto = localStorage.getItem(NOTICE_KEY)
      if (!visto) setVisible(true)
    } catch {
      // localStorage indisponível — não exibir
    }
  }, [])

  function dispensar() {
    try {
      localStorage.setItem(NOTICE_KEY, '1')
    } catch {
      // silencioso
    }
    setVisible(false)
  }

  if (!visible) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-5 rounded-2xl px-4 py-3 flex items-start gap-3 min-w-0 max-w-full"
      style={{
        background: isLight ? 'rgba(212,175,55,0.08)' : 'rgba(212,175,55,0.07)',
        border: '1px solid rgba(212,175,55,0.28)',
      }}
    >
      <FileText size={16} className="mt-0.5 flex-shrink-0" style={{ color: '#D4AF37' }} />
      <div className="flex-1 min-w-0">
        <p
          className="text-sm font-semibold break-words"
          style={{ color: isLight ? '#1E1E1E' : '#eee' }}
        >
          Atualizamos nossos Termos e Política de Privacidade
        </p>
        <p
          className="text-xs mt-1 break-words leading-relaxed"
          style={{ color: isLight ? '#6B7280' : '#888' }}
        >
          Incluímos detalhes sobre cookies, operadores de dados e seus direitos como titular.{' '}
          <Link
            href="/termos"
            className="underline underline-offset-2 hover:opacity-80 transition-opacity"
            style={{ color: '#D4AF37' }}
          >
            Ver Termos
          </Link>
          {' · '}
          <Link
            href="/privacidade"
            className="underline underline-offset-2 hover:opacity-80 transition-opacity"
            style={{ color: '#D4AF37' }}
          >
            Ver Política de Privacidade
          </Link>
        </p>
      </div>
      <button
        type="button"
        onClick={dispensar}
        aria-label="Dispensar aviso"
        className="flex-shrink-0 p-1 rounded transition-opacity hover:opacity-70"
        style={{ color: isLight ? '#9CA3AF' : '#666' }}
      >
        <X size={15} />
      </button>
    </div>
  )
}
