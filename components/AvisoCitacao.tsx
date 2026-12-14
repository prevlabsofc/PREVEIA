'use client'

import { useMemo } from 'react'
import { temCitacaoJuridica } from '@/lib/detectar-citacoes'

export const TEXTO_AVISO_CITACAO =
  'Verifique esta citação na fonte oficial antes de usar — IAs podem cometer erros em referências jurídicas específicas.'

interface AvisoCitacaoProps {
  /** Conteúdo gerado por IA que será inspecionado em busca de citações jurídicas. */
  text: string
  isLight?: boolean
  className?: string
}

export function AvisoCitacao({ text, className = '' }: AvisoCitacaoProps) {
  const mostrar = useMemo(() => temCitacaoJuridica(text), [text])

  if (!mostrar) return null

  return (
    <p
      role="note"
      title={TEXTO_AVISO_CITACAO}
      className={`leading-snug whitespace-normal ${className}`}
      style={{
        margin: 0,
        padding: 0,
        fontSize: 11,
        lineHeight: 1.4,
        color: 'var(--text-muted)',
        background: 'transparent',
        border: 'none',
      }}
    >
      {TEXTO_AVISO_CITACAO}
    </p>
  )
}
