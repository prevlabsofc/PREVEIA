'use client'

import Link from 'next/link'
import { AlertCircle } from 'lucide-react'
import type { ProgressoCadastro } from '@/lib/cadastro-progresso'

type Props = {
  progresso: ProgressoCadastro
  isLight?: boolean
  /** Dispensa o aviso (localStorage). O restante do app continua liberado. */
  onDismiss?: () => void
}

export function BannerCadastroIncompleto({ progresso, isLight, onDismiss }: Props) {
  if (progresso.completo || progresso.percent >= 100) return null

  const faltam = progresso.pendentes.slice(0, 3).map((p) => p.label)
  const resto = progresso.pendentes.length - faltam.length
  const destino = progresso.pendentes[0]?.href || '/configuracoes?tab=pessoal'

  return (
    <div
      className="mb-5 flex items-start gap-2 rounded-2xl px-4 py-3"
      style={{
        background: isLight ? 'rgba(212,175,55,0.08)' : 'rgba(212,175,55,0.06)',
        border: '1px solid rgba(212,175,55,0.22)',
      }}
    >
      <Link href={destino} className="block min-w-0 flex-1 transition-opacity hover:opacity-90">
      <div className="flex items-start gap-3 min-w-0">
        <AlertCircle size={16} color="#D4AF37" className="mt-0.5 flex-shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
            <p
              className="text-sm font-semibold break-words"
              style={{ color: isLight ? '#1E1E1E' : '#eee' }}
            >
              Complete seu perfil ({progresso.percent}%)
            </p>
            <span
              className="text-[11px] font-medium flex-shrink-0 self-start sm:self-center"
              style={{ color: '#D4AF37' }}
            >
              Continuar →
            </span>
          </div>
          <p
            className="text-xs mt-1 break-words"
            style={{ color: isLight ? '#6B7280' : '#888' }}
          >
            Falta: {faltam.join(', ')}
            {resto > 0 ? ` e mais ${resto}` : ''}
          </p>
          <div
            className="mt-2 h-1 rounded-full overflow-hidden"
            style={{ background: isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)' }}
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${progresso.percent}%`,
                background: 'linear-gradient(90deg,#D4AF37,#F0D060)',
              }}
            />
          </div>
        </div>
      </div>
      </Link>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          className="flex-shrink-0 text-xs font-medium px-1"
          style={{ color: isLight ? '#6B7280' : '#888' }}
          aria-label="Dispensar aviso de perfil"
        >
          Agora não
        </button>
      ) : null}
    </div>
  )
}
