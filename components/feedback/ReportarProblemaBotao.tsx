'use client'

import type { CSSProperties } from 'react'
import { Bug } from 'lucide-react'

type Props = {
  onClick: () => void
  variant?: 'menu' | 'suporte'
  className?: string
  style?: CSSProperties
}

/** Botão discreto para abrir o formulário de relato. */
export function ReportarProblemaBotao({
  onClick,
  variant = 'menu',
  className = '',
  style,
}: Props) {
  if (variant === 'suporte') {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`text-[10px] underline-offset-2 hover:underline ${className}`}
        style={{ color: '#888', ...style }}
      >
        Reportar problema
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs transition-colors duration-200 ${className}`}
      style={style}
      role="menuitem"
    >
      <Bug size={14} /> Reportar problema
    </button>
  )
}
