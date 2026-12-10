'use client'

import type { ReactNode } from 'react'
import { Check } from 'lucide-react'

const OURO = '#D4AF37'

export function PeticaoChatCard({
  isLight,
  title,
  done,
  children,
  footer,
}: {
  isLight: boolean
  title: string
  done?: boolean
  children?: ReactNode
  footer?: ReactNode
}) {
  return (
    <div
      className="w-full max-w-xl rounded-2xl overflow-hidden"
      style={{
        background: isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)',
        border: `1px solid ${done ? 'rgba(34,197,94,0.35)' : 'rgba(212,175,55,0.28)'}`,
      }}
    >
      <div
        className="flex items-center gap-2 px-4 py-2.5"
        style={{
          borderBottom: `1px solid ${isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)'}`,
          background: done
            ? 'rgba(34,197,94,0.08)'
            : 'rgba(212,175,55,0.08)',
        }}
      >
        {done ? (
          <span
            className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0"
            style={{ background: 'rgba(34,197,94,0.2)', color: '#22C55E' }}
          >
            <Check size={12} strokeWidth={3} />
          </span>
        ) : (
          <span
            className="w-1.5 h-4 rounded-full flex-shrink-0"
            style={{ background: OURO }}
            aria-hidden
          />
        )}
        <h3
          className="text-xs font-bold tracking-wide"
          style={{ color: done ? '#22C55E' : OURO }}
        >
          {title}
        </h3>
      </div>
      {!done && children ? <div className="p-4 space-y-3">{children}</div> : null}
      {done && children ? (
        <div className="px-4 py-2 text-[11px] opacity-70" style={{ color: isLight ? '#555' : '#999' }}>
          {children}
        </div>
      ) : null}
      {!done && footer ? (
        <div
          className="px-4 py-3"
          style={{ borderTop: `1px solid ${isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)'}` }}
        >
          {footer}
        </div>
      ) : null}
    </div>
  )
}

export function PeticaoContinuarBtn({
  onClick,
  disabled,
  label = 'Continuar',
}: {
  onClick: () => void
  disabled?: boolean
  label?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="btn-gold w-full h-10 rounded-xl text-sm font-bold disabled:opacity-50"
    >
      {label}
    </button>
  )
}

export function campoLabel(text: string, required?: boolean) {
  return (
    <label className="block text-[10px] font-bold tracking-widest mb-1.5" style={{ color: 'rgba(212,175,55,0.75)' }}>
      {text}
      {required ? <span style={{ color: '#ef4444' }}> *</span> : null}
    </label>
  )
}
