'use client'

import { Lock } from 'lucide-react'
import type { TipoAtuacao } from '@/lib/escritorio'
import { textoFazParteDoEscritorio } from '@/lib/equipe'

type Props = {
  value: TipoAtuacao
  onChange: (v: TipoAtuacao) => void
  disabled?: boolean
  isLight?: boolean
  /** Membro de equipe: só Escritório, travado. */
  lockedEquipe?: boolean
  nomeEscritorioEquipe?: string | null
}

export function TipoAtuacaoSegmented({
  value,
  onChange,
  disabled,
  isLight,
  lockedEquipe,
  nomeEscritorioEquipe,
}: Props) {
  const title = isLight ? '#1E1E1E' : '#fff'
  const track = isLight ? '#F0EEE8' : 'rgba(255,255,255,0.06)'
  const border = isLight ? '#E4E0D6' : 'rgba(255,255,255,0.1)'
  const obsColor = isLight ? 'rgba(30,30,30,0.55)' : 'rgba(255,255,255,0.55)'

  if (lockedEquipe) {
    return (
      <div>
        <p
          className="text-xs font-medium mb-2"
          style={{ color: isLight ? '#5E5E5E' : '#9ca3af' }}
        >
          Tipo de escritório
        </p>
        <div
          className="w-full rounded-2xl p-4 sm:p-5"
          style={{
            background: isLight ? 'rgba(212,175,55,0.1)' : 'rgba(212,175,55,0.12)',
            border: '2px solid #D4AF37',
          }}
          aria-disabled
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-base font-normal" style={{ color: title }}>
              Escritório
            </span>
            <Lock size={14} style={{ color: obsColor }} aria-hidden />
          </div>
          <p className="mt-1.5 text-sm leading-relaxed" style={{ color: obsColor }}>
            {textoFazParteDoEscritorio(nomeEscritorioEquipe)}
          </p>
        </div>
      </div>
    )
  }

  const opts: Array<{ id: TipoAtuacao; label: string; obs: string }> = [
    {
      id: 'autonomo',
      label: 'Escritório autônomo',
      obs: 'Sem equipe — só você usa o Marple.',
    },
    {
      id: 'escritorio',
      label: 'Escritório',
      obs: 'Com equipe — você convida outros advogados e colaboradores.',
    },
  ]

  return (
    <div>
      <p
        className="text-xs font-medium mb-2"
        style={{ color: isLight ? '#5E5E5E' : '#9ca3af' }}
      >
        Tipo de escritório
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {opts.map((o) => {
          const active = value === o.id
          return (
            <button
              key={o.id}
              type="button"
              disabled={disabled}
              onClick={() => onChange(o.id)}
              className="w-full text-left rounded-2xl p-4 sm:p-5 transition-all disabled:opacity-60"
              style={{
                background: active
                  ? isLight
                    ? 'rgba(212,175,55,0.1)'
                    : 'rgba(212,175,55,0.12)'
                  : track,
                border: active ? '2px solid #D4AF37' : `1px solid ${border}`,
                boxShadow: active ? '0 8px 24px rgba(212,175,55,0.16)' : 'none',
              }}
            >
              <span className="text-base font-normal" style={{ color: title }}>
                {o.label}
              </span>
              <p className="mt-1.5 text-sm leading-relaxed" style={{ color: obsColor }}>
                {o.obs}
              </p>
            </button>
          )
        })}
      </div>
    </div>
  )
}
