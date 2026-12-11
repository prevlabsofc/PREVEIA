'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ClipboardList, Loader2, UserRound } from 'lucide-react'
import type { ProgressoCadastro } from '@/lib/cadastro-progresso'
import {
  faltaEscritorioNome,
  hrefCompletarCadastro,
  listaFaltantes,
  salvarRetornoCadastro,
} from '@/lib/cadastro-incompleto'

type Props = {
  progresso: ProgressoCadastro
  /** Nome da área: "IA Geral", "Chat Interno", "Financeiro"… */
  nomeArea: string
  isLight?: boolean
  /** Compacto (ex.: card dentro do chat). */
  compact?: boolean
  /** Cria escritório individual com o nome do advogado. */
  onAtuarSemEscritorio?: () => Promise<void> | void
  className?: string
}

export function CadastroIncompletoCard({
  progresso,
  nomeArea,
  isLight,
  compact,
  onAtuarSemEscritorio,
  className,
}: Props) {
  const router = useRouter()
  const [busySolo, setBusySolo] = useState(false)
  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#6B7280' : '#9ca3af'
  const cardBg = isLight ? '#FFFFFF' : 'rgba(255,255,255,0.03)'
  const border = isLight ? '#EDEDED' : 'rgba(255,255,255,0.08)'
  const track = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)'
  const faltam = listaFaltantes(progresso)
  const mostrarSolo = Boolean(onAtuarSemEscritorio) && faltaEscritorioNome(progresso)

  function irCompletar() {
    const returnTo =
      typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : null
    if (returnTo) salvarRetornoCadastro(returnTo)
    router.push(hrefCompletarCadastro(progresso, { returnTo }))
  }

  async function atuarSolo() {
    if (!onAtuarSemEscritorio || busySolo) return
    setBusySolo(true)
    try {
      await onAtuarSemEscritorio()
    } finally {
      setBusySolo(false)
    }
  }

  return (
    <div
      className={[
        'w-full mx-auto rounded-2xl text-center',
        compact ? 'max-w-md px-5 py-6' : 'max-w-lg px-6 py-10 sm:px-10 sm:py-12',
        className || '',
      ].join(' ')}
      style={{
        background: cardBg,
        border: `1px solid ${border}`,
        boxShadow: isLight
          ? '0 12px 40px rgba(0,0,0,0.06)'
          : '0 16px 48px rgba(0,0,0,0.35)',
      }}
      role="status"
    >
      <div
        className={[
          'mx-auto mb-4 rounded-2xl flex items-center justify-center',
          compact ? 'w-12 h-12' : 'w-16 h-16',
        ].join(' ')}
        style={{
          background: 'rgba(212,175,55,0.12)',
          border: '1px solid rgba(212,175,55,0.28)',
        }}
      >
        {compact ? (
          <ClipboardList size={22} color="#D4AF37" />
        ) : (
          <UserRound size={28} color="#D4AF37" />
        )}
      </div>

      <h2
        className={[
          'font-bold tracking-tight',
          compact ? 'text-base' : 'text-xl sm:text-2xl',
        ].join(' ')}
        style={{ color: title }}
      >
        Complete seu cadastro para usar {nomeArea}
      </h2>

      {faltam ? (
        <p
          className={['mt-2', compact ? 'text-xs' : 'text-sm'].join(' ')}
          style={{ color: muted }}
        >
          Falta: {faltam}
        </p>
      ) : null}

      <div className={compact ? 'mt-4' : 'mt-5'}>
        <div className="flex items-center justify-between mb-1.5 px-0.5">
          <span className="text-[11px] font-medium" style={{ color: muted }}>
            Progresso
          </span>
          <span className="text-[11px] font-bold" style={{ color: '#D4AF37' }}>
            {progresso.percent}%
          </span>
        </div>
        <div className="h-2 rounded-full overflow-hidden" style={{ background: track }}>
          <div
            className="h-full rounded-full transition-[width] duration-500"
            style={{
              width: `${Math.max(4, progresso.percent)}%`,
              background: 'linear-gradient(90deg,#D4AF37,#F0D060)',
            }}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={irCompletar}
        className={[
          'mt-6 w-full rounded-xl font-bold transition-opacity hover:opacity-90',
          compact ? 'px-4 py-3 text-sm' : 'px-5 py-3.5 text-sm sm:text-base',
        ].join(' ')}
        style={{
          background: 'linear-gradient(135deg,#D4AF37,#B8941F)',
          color: '#0a0a0a',
          boxShadow: '0 8px 24px rgba(212,175,55,0.28)',
        }}
      >
        Completar cadastro agora
      </button>

      {mostrarSolo ? (
        <button
          type="button"
          onClick={() => void atuarSolo()}
          disabled={busySolo}
          className="mt-3 inline-flex items-center justify-center gap-2 text-xs font-medium underline-offset-2 hover:underline disabled:opacity-60"
          style={{ color: muted }}
        >
          {busySolo ? <Loader2 size={12} className="animate-spin" /> : null}
          Atuo sem escritório/sociedade
        </button>
      ) : null}
    </div>
  )
}
