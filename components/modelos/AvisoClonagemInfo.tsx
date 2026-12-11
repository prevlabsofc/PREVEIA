'use client'

import { Info } from 'lucide-react'
import { REGRA_CLONAGEM_CURTA } from '@/lib/modelos-pessoais/client'

type Props = {
  isLight?: boolean
  className?: string
  /** Texto custom (padrão = regra curta). */
  texto?: string
}

/** Linha cinza com ícone de informação — regra DOCX vs PDF. */
export function AvisoClonagemInfo({ isLight, className = '', texto }: Props) {
  const muted = isLight ? '#6B7280' : '#9CA3AF'
  return (
    <p
      className={`flex items-start gap-1.5 text-[11px] leading-snug ${className}`}
      style={{ color: muted }}
    >
      <Info size={13} className="flex-shrink-0 mt-0.5" aria-hidden />
      <span>{texto || REGRA_CLONAGEM_CURTA}</span>
    </p>
  )
}
