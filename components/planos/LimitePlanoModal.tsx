'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { X, Zap, Package } from 'lucide-react'
import { useEscapeKey } from '@/lib/use-escape-key'
import {
  RECURSO_LABEL,
  cardProximoPlanoQueAumenta,
  formatarLimiteRecurso,
  formatarRenovaEmBr,
  recursoTemPacoteAvulso,
  type PlanLimitReachedBody,
  type RecursoPlano,
} from '@/lib/planos/plan-limite'
import { LIMITES_POR_PLANO, type PlanoLimiteId } from '@/lib/planos/limites'
import { formatarPrecoBrl, urlCheckoutPacote } from '@/lib/planos/pacotes'
import { SITE_EMAIL_SUPORTE } from '@/lib/seo/site'

export type LimitePlanoPayload = PlanLimitReachedBody

type Props = {
  open: boolean
  payload: LimitePlanoPayload | null
  onClose: () => void
  isLight?: boolean
}

const QTD_PACOTE_MSG = 500
const QTD_PACOTE_PET = 50

function hrefPacoteDoRecurso(recurso: RecursoPlano): string | null {
  if (recurso === 'mensagens') {
    return urlCheckoutPacote({ tipo: 'mensagens', qtd: QTD_PACOTE_MSG })
  }
  if (recurso === 'peticoes') {
    return urlCheckoutPacote({ tipo: 'peticoes', qtd: QTD_PACOTE_PET })
  }
  return null
}

export function LimitePlanoModal({
  open,
  payload,
  onClose,
  isLight = false,
}: Props) {
  const titleId = useId()
  const descId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => setMounted(true), [])

  useEscapeKey(open, onClose)

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const panel = panelRef.current
    if (!panel) return
    const t = window.setTimeout(() => {
      ;(closeBtnRef.current || panel).focus()
    }, 0)

    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Tab' || !panel) return
      const focusables = panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
      )
      const list = Array.from(focusables).filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      )
      if (list.length === 0) return
      const first = list[0]!
      const last = list[list.length - 1]!
      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault()
          last.focus()
        }
      } else if (document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(t)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (!open || !mounted || !payload) return null

  const planoId = payload.plano_atual as PlanoLimiteId
  const recurso = payload.recurso
  const labelRecurso = RECURSO_LABEL[recurso] || recurso
  const textoEscritorio = payload.escopo === 'escritorio'
  const proximo = cardProximoPlanoQueAumenta(planoId, recurso)
  const podeAlterar = payload.pode_alterar_plano
  const renovaFmt = formatarRenovaEmBr(payload.renova_em)
  const temPacote =
    recursoTemPacoteAvulso(recurso) &&
    planoId !== 'trial' &&
    Boolean(hrefPacoteDoRecurso(recurso))
  const hrefPacote = hrefPacoteDoRecurso(recurso)
  const hrefUpgrade = proximo
    ? `/checkout/${proximo.id}?ciclo=mensal`
    : '/assinatura'

  const shellBg = isLight ? '#ffffff' : '#141410'
  const border = isLight ? '#EDEDED' : 'rgba(212,175,55,0.28)'
  const text = isLight ? '#1E1E1E' : '#ffffff'
  const muted = isLight ? '#5E5E5E' : '#A3A3A3'
  const cardBg = isLight ? 'rgba(212,175,55,0.08)' : 'rgba(212,175,55,0.1)'
  const cardBorder = '1px solid rgba(212,175,55,0.35)'
  const secBtnBg = isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)'
  const secBtnBorder = isLight
    ? '1px solid rgba(0,0,0,0.1)'
    : '1px solid rgba(255,255,255,0.12)'

  const textoUso = textoEscritorio
    ? `Seu escritório usou ${payload.usado} de ${payload.limite} ${labelRecurso}.`
    : `Você usou ${payload.usado} de ${payload.limite} ${labelRecurso}.`

  const limiteProximoFmt = proximo
    ? formatarLimiteRecurso(recurso, proximo.limite)
    : null

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 sm:p-6"
      style={{
        background: 'rgba(0,0,0,0.72)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
      }}
      data-modal-open="true"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
        className="relative w-full max-w-md rounded-2xl p-5 sm:p-6 shadow-2xl outline-none"
        style={{ background: shellBg, border: `1px solid ${border}` }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-lg"
          style={{ color: muted }}
          aria-label="Fechar"
        >
          <X size={16} />
        </button>

        <h2
          id={titleId}
          className="text-base sm:text-lg font-bold pr-8 mb-2"
          style={{ color: text }}
        >
          Você atingiu o limite de {labelRecurso} do seu plano
        </h2>

        <div id={descId} className="space-y-2 mb-4">
          <p className="text-sm" style={{ color: muted }}>
            {textoUso}
            {payload.codigo === 'trial_expirado'
              ? ' Seu teste encerrou — assine um plano para continuar.'
              : ''}
          </p>
          {renovaFmt && (
            <p className="text-xs" style={{ color: muted }}>
              Seu limite renova em {renovaFmt}.
            </p>
          )}
          {planoId !== 'trial' && LIMITES_POR_PLANO[planoId] && (
            <p className="text-[11px]" style={{ color: muted }}>
              Plano atual: {LIMITES_POR_PLANO[planoId].nome}
            </p>
          )}
        </div>

        {podeAlterar && proximo && (
          <div
            className="rounded-xl p-3.5 mb-4"
            style={{ background: cardBg, border: cardBorder }}
          >
            <p
              className="text-[10px] font-bold tracking-wide uppercase mb-1"
              style={{ color: '#D4AF37' }}
            >
              Próximo plano
            </p>
            <p className="text-sm font-bold" style={{ color: text }}>
              {proximo.nome}
            </p>
            <p className="text-xs mt-0.5" style={{ color: muted }}>
              {formatarPrecoBrl(proximo.precoMensalBrl)}/mês ·{' '}
              {limiteProximoFmt} {labelRecurso}
            </p>
          </div>
        )}

        {!podeAlterar ? (
          <p className="text-sm mb-3" style={{ color: muted }}>
            Fale com o responsável pelo escritório para aumentar o plano.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {proximo && (
              <Link
                href={hrefUpgrade}
                onClick={onClose}
                className="btn-gold flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold"
              >
                <Zap size={13} /> Aumentar plano
              </Link>
            )}

            {temPacote && hrefPacote && (
              <Link
                href={hrefPacote}
                onClick={onClose}
                className={
                  !proximo
                    ? 'btn-gold flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold'
                    : 'flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold'
                }
                style={
                  !proximo
                    ? undefined
                    : {
                        background: secBtnBg,
                        border: secBtnBorder,
                        color: text,
                      }
                }
              >
                <Package size={13} /> Comprar pacote avulso
              </Link>
            )}

            {!proximo && !temPacote && (
              <a
                href={`mailto:${SITE_EMAIL_SUPORTE}`}
                onClick={onClose}
                className="btn-gold flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold"
              >
                Falar com o suporte
              </a>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-3 w-full text-center text-xs py-2 underline-offset-2 hover:underline"
          style={{ color: muted }}
        >
          Agora não
        </button>
      </div>
    </div>,
    document.body,
  )
}

/** Hook local (preferir o provider global). */
export function useLimitePlanoModalLocal() {
  const [open, setOpen] = useState(false)
  const [payload, setPayload] = useState<LimitePlanoPayload | null>(null)

  function abrir(p: LimitePlanoPayload) {
    setPayload(p)
    setOpen(true)
  }

  function fechar() {
    setOpen(false)
  }

  return { open, payload, abrir, fechar, setOpen }
}
