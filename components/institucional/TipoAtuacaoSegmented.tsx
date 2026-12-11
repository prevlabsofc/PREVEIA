'use client'

import type { TipoAtuacao } from '@/lib/escritorio'

type Props = {
  value: TipoAtuacao
  onChange: (v: TipoAtuacao) => void
  disabled?: boolean
  isLight?: boolean
}

export function TipoAtuacaoSegmented({
  value,
  onChange,
  disabled,
  isLight,
}: Props) {
  const title = isLight ? '#1E1E1E' : '#fff'
  const track = isLight ? '#F0EEE8' : 'rgba(255,255,255,0.06)'
  const border = isLight ? '#E4E0D6' : 'rgba(255,255,255,0.1)'

  const opts: Array<{ id: TipoAtuacao; label: string }> = [
    { id: 'autonomo', label: 'Advogado autônomo' },
    { id: 'escritorio', label: 'Escritório' },
  ]

  return (
    <div>
      <p
        className="text-xs font-medium mb-2"
        style={{ color: isLight ? '#5E5E5E' : '#9ca3af' }}
      >
        Tipo de atuação
      </p>
      <div
        role="tablist"
        aria-label="Tipo de atuação"
        className="inline-flex w-full sm:w-auto rounded-xl p-1 gap-1"
        style={{ background: track, border: `1px solid ${border}` }}
      >
        {opts.map((o) => {
          const active = value === o.id
          return (
            <button
              key={o.id}
              type="button"
              role="tab"
              aria-selected={active}
              disabled={disabled}
              onClick={() => onChange(o.id)}
              className="flex-1 sm:flex-none rounded-lg px-4 py-2.5 text-sm font-semibold transition-all disabled:opacity-60"
              style={{
                background: active
                  ? 'linear-gradient(135deg,#D4AF37,#B8941F)'
                  : 'transparent',
                color: active ? '#0a0a0a' : title,
                boxShadow: active ? '0 4px 14px rgba(212,175,55,0.28)' : 'none',
              }}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
