'use client'

import { useEffect, useMemo } from 'react'
import { ErroAvisoCard } from '@/components/erros/ErroAvisoCard'
import {
  classificarErroTela,
  obterVersaoApp,
  registrarErroAutomatico,
  reportarNoSentry,
} from '@/lib/erros'

type Props = {
  error: Error & { digest?: string }
  reset: () => void
}

/**
 * Fallback visual compartilhado por app/global-error.tsx
 * (sem providers do dashboard — tema escuro neutro).
 */
export function ErroGlobalFallback({ error, reset }: Props) {
  const relatorio = useMemo(() => {
    const base = classificarErroTela(error)
    const msg = [base.mensagemTecnica, error.digest ? `digest:${error.digest}` : '']
      .filter(Boolean)
      .join(' | ')
      .slice(0, 200)
    return { ...base, mensagemTecnica: msg || base.mensagemTecnica }
  }, [error])

  useEffect(() => {
    reportarNoSentry(relatorio, error)
    void obterVersaoApp().then((v) => {
      if (v) relatorio.versaoApp = v
    })
    void registrarErroAutomatico(relatorio)
  }, [error, relatorio])

  return (
    <div
      style={{
        margin: 0,
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#050505',
        color: '#F5F0E6',
        fontFamily: 'system-ui, sans-serif',
        padding: 24,
      }}
    >
      <ErroAvisoCard
        relatorio={relatorio}
        isLight={false}
        variante="tela"
        onRetry={reset}
      />
    </div>
  )
}
