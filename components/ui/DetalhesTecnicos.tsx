'use client'

import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

type Props = {
  children: ReactNode
  /** Aberto por padrão (ex.: admin de conteúdo). */
  defaultOpen?: boolean
  /** Força aberto e sem recolhível (admin vê tudo). */
  forcarAberto?: boolean
  isLight?: boolean
  titulo?: string
  className?: string
}

/**
 * Esconde jargão técnico ({{variáveis}}, DOCX, fila, etc.) atrás de
 * “Detalhes técnicos”, fechado por padrão — exceto para admin de conteúdo.
 */
export function DetalhesTecnicos({
  children,
  defaultOpen = false,
  forcarAberto = false,
  isLight = false,
  titulo = 'Detalhes técnicos',
  className = '',
}: Props) {
  const [open, setOpen] = useState(defaultOpen || forcarAberto)
  const muted = isLight ? 'var(--text-muted, #5E5E5E)' : 'var(--text-muted, #A3A3A3)'
  const border = isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.08)'

  if (forcarAberto) {
    return <div className={className}>{children}</div>
  }

  return (
    <div className={className} style={{ borderTop: border, paddingTop: 10, marginTop: 8 }}>
      <button
        type="button"
        className="inline-flex items-center gap-1.5 text-sm font-medium"
        style={{ color: muted }}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <ChevronDown
          size={15}
          aria-hidden
          className="transition-transform"
          style={{ transform: open ? 'rotate(0deg)' : 'rotate(-90deg)' }}
        />
        {titulo}
      </button>
      {open ? <div className="mt-2 space-y-2">{children}</div> : null}
    </div>
  )
}
