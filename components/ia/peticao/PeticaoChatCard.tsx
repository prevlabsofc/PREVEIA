'use client'

import type { ReactNode } from 'react'
import { Check } from 'lucide-react'

const OURO = '#D4AF37'

export function PeticaoChatCard({
  isLight,
  title,
  subtitle,
  done,
  children,
  footer,
}: {
  isLight: boolean
  title: string
  subtitle?: string
  done?: boolean
  children?: ReactNode
  footer?: ReactNode
}) {
  return (
    <div
      className="w-full rounded-2xl overflow-hidden"
      style={{
        background: isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)',
        border: `1px solid ${done ? 'rgba(34,197,94,0.35)' : isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.1)'}`,
      }}
    >
      <div
        className="flex items-start gap-2 px-4 py-2.5"
        style={{
          borderBottom: `1px solid ${isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)'}`,
          background: done
            ? 'rgba(34,197,94,0.08)'
            : isLight
              ? 'rgba(0,0,0,0.02)'
              : 'rgba(255,255,255,0.03)',
        }}
      >
        {done ? (
          <span
            className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
            style={{ background: 'rgba(34,197,94,0.2)', color: '#22C55E' }}
          >
            <Check size={12} strokeWidth={3} />
          </span>
        ) : (
          <span
            className="w-1.5 h-4 rounded-full flex-shrink-0 mt-1"
            style={{ background: OURO }}
            aria-hidden
          />
        )}
        <div className="min-w-0 flex-1">
          <h3
            className="font-bold leading-tight"
            style={{ color: done ? '#22C55E' : isLight ? '#1E1E1E' : '#F5F0E6', fontSize: 15 }}
          >
            {title}
          </h3>
          {subtitle ? (
            <p className="text-xs mt-0.5" style={{ color: isLight ? '#6B7280' : '#9CA3AF' }}>
              {subtitle}
            </p>
          ) : null}
        </div>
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
