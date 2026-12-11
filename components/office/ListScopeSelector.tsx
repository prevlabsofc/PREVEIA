'use client'

import { Building2, Layers } from 'lucide-react'
import type { ListScopeMode } from '@/lib/office-scope'

type Props = {
  value: ListScopeMode
  onChange: (mode: ListScopeMode) => void
  isLight?: boolean
  /** Esconde se só há um escritório e não há espaço pessoal relevante. */
  visible?: boolean
}

export function ListScopeSelector({
  value,
  onChange,
  isLight = false,
  visible = true,
}: Props) {
  if (!visible) return null

  const muted = isLight ? '#6B6457' : '#999'
  const activeBg = isLight ? '#FFF8E7' : 'rgba(212,175,55,0.16)'
  const activeBorder = '#D4AF37'
  const idleBg = isLight ? '#F5F5F5' : 'rgba(255,255,255,0.04)'
  const idleBorder = isLight ? '#E8E8E8' : 'rgba(255,255,255,0.08)'
  const text = isLight ? '#18213A' : '#fff'

  const opts: { id: ListScopeMode; label: string; icon: typeof Building2 }[] = [
    { id: 'current', label: 'Este escritório', icon: Building2 },
    { id: 'all', label: 'Todos os meus escritórios', icon: Layers },
  ]

  return (
    <div
      className="inline-flex items-center gap-1 p-1 rounded-xl"
      style={{ background: isLight ? '#F0EBE0' : 'rgba(255,255,255,0.03)' }}
      role="group"
      aria-label="Escopo de listagem"
    >
      {opts.map(({ id, label, icon: Icon }) => {
        const active = value === id
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all"
            style={{
              background: active ? activeBg : idleBg,
              border: `1px solid ${active ? activeBorder : idleBorder}`,
              color: active ? (isLight ? '#7A5A10' : '#D4AF37') : muted,
            }}
            title={label}
          >
            <Icon size={12} color={active ? '#D4AF37' : muted} />
            <span className="hidden sm:inline" style={{ color: active ? text : muted }}>
              {label}
            </span>
            <span className="sm:hidden" style={{ color: active ? text : muted }}>
              {id === 'current' ? 'Este' : 'Todos'}
            </span>
          </button>
        )
      })}
    </div>
  )
}
