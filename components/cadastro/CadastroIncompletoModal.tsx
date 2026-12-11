'use client'

import { useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { ClipboardList, X } from 'lucide-react'
import { useEscapeKey } from '@/lib/use-escape-key'
import type { ProgressoCadastro } from '@/lib/cadastro-progresso'
import {
  hrefCompletarCadastro,
  listaFaltantes,
  marcarModalCadastroMostradoNaSessao,
  salvarRetornoCadastro,
  snoozeModalCadastro24h,
} from '@/lib/cadastro-incompleto'

type Props = {
  open: boolean
  onClose: () => void
  progresso: ProgressoCadastro
  isLight?: boolean
  returnTo?: string | null
}

export function CadastroIncompletoModal({
  open,
  onClose,
  progresso,
  isLight,
  returnTo,
}: Props) {
  const router = useRouter()
  const titleId = useId()
  const [mounted, setMounted] = useState(false)
  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#6B7280' : '#9ca3af'
  const shellBg = isLight ? '#FFFFFF' : '#141410'
  const border = isLight ? '#EDEDED' : 'rgba(255,255,255,0.1)'
  const track = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)'
  const faltam = listaFaltantes(progresso)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEscapeKey(open, onClose)

  useEffect(() => {
    if (!open) return
    marcarModalCadastroMostradoNaSessao()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  if (!open || !mounted || progresso.completo) return null

  function completarAgora() {
    const destino =
      returnTo ||
      (typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : '/dashboard')
    salvarRetornoCadastro(destino)
    onClose()
    router.push(hrefCompletarCadastro(progresso, { returnTo: destino }))
  }

  function lembrarDepois() {
    snoozeModalCadastro24h()
    onClose()
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 sm:p-8"
      style={{
        background: 'rgba(0,0,0,0.62)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
      }}
      data-modal-open="true"
      onClick={lembrarDepois}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative w-full max-w-md rounded-2xl px-6 py-7 sm:px-8 sm:py-8 shadow-2xl"
        style={{ background: shellBg, border: `1px solid ${border}` }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={lembrarDepois}
          className="absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/5"
          style={{ color: muted }}
          aria-label="Fechar"
        >
          <X size={16} />
        </button>

        <div
          className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl"
          style={{
            background: 'rgba(212,175,55,0.12)',
            border: '1px solid rgba(212,175,55,0.28)',
          }}
        >
          <ClipboardList size={24} color="#D4AF37" />
        </div>

        <h2
          id={titleId}
          className="text-center text-xl font-bold tracking-tight"
          style={{ color: title }}
        >
          Conclua seu cadastro
        </h2>

        {faltam ? (
          <p className="mt-2 text-center text-sm" style={{ color: muted }}>
            Falta: {faltam}
          </p>
        ) : (
          <p className="mt-2 text-center text-sm" style={{ color: muted }}>
            Faltam alguns dados para liberar petições e o restante do sistema.
          </p>
        )}

        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between px-0.5">
            <span className="text-[11px] font-medium" style={{ color: muted }}>
              Progresso
            </span>
            <span className="text-[11px] font-bold" style={{ color: '#D4AF37' }}>
              {progresso.percent}%
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full" style={{ background: track }}>
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.max(4, progresso.percent)}%`,
                background: 'linear-gradient(90deg,#D4AF37,#F0D060)',
              }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={completarAgora}
          className="mt-6 w-full rounded-xl px-5 py-3.5 text-sm font-bold transition-opacity hover:opacity-90"
          style={{
            background: 'linear-gradient(135deg,#D4AF37,#B8941F)',
            color: '#0a0a0a',
            boxShadow: '0 8px 24px rgba(212,175,55,0.28)',
          }}
        >
          Completar agora
        </button>

        <button
          type="button"
          onClick={lembrarDepois}
          className="mt-3 w-full py-2 text-xs font-medium hover:underline"
          style={{ color: muted }}
        >
          Lembrar depois
        </button>
      </div>
    </div>,
    document.body,
  )
}
