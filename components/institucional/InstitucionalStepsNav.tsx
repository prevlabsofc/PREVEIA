'use client'

import { Check } from 'lucide-react'
import type { EtapaProgresso, InstitucionalTabId } from '@/lib/institucional-progresso'

export type StepDef = {
  id: InstitucionalTabId
  label: string
  shortLabel: string
  number: number
}

type Props = {
  steps: StepDef[]
  activeId: InstitucionalTabId
  etapas: EtapaProgresso[]
  feitas: number
  total: number
  isLight: boolean
  nextHintId: InstitucionalTabId | null
  onSelect: (id: InstitucionalTabId) => void
}

export function InstitucionalStepsNav({
  steps,
  activeId,
  etapas,
  feitas,
  total,
  isLight,
  nextHintId,
  onSelect,
}: Props) {
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const title = isLight ? '#1E1E1E' : '#fff'
  const byId = new Map(etapas.map((e) => [e.id, e]))
  const pct = total > 0 ? Math.round((feitas / total) * 100) : 0

  return (
    <div className="mb-6 space-y-4">
      <div>
        <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
          <p className="text-sm font-semibold" style={{ color: title }}>
            Configuração do escritório:{' '}
            <span style={{ color: '#D4AF37' }}>
              {feitas} de {total} etapas
            </span>
          </p>
          <span className="text-[11px] font-medium" style={{ color: muted }}>
            {pct}%
          </span>
        </div>
        <div
          className="h-1.5 rounded-full overflow-hidden"
          style={{ background: isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)' }}
        >
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${pct}%`,
              background: 'linear-gradient(90deg,#D4AF37,#F0D060)',
            }}
          />
        </div>
      </div>

      <div
        className="flex items-stretch gap-0 overflow-x-auto scroll-smooth pb-1 -mx-1 px-1 overscroll-x-contain snap-x snap-mandatory [scrollbar-width:thin]"
      >
        {steps.map((step, idx) => {
          const prog = byId.get(step.id)
          const active = activeId === step.id
          const completo = !!prog?.completo
          const faltando = prog?.faltando ?? 0
          const showNext = nextHintId === step.id && !active
          const isLast = idx === steps.length - 1

          return (
            <div key={step.id} className="flex items-center min-w-0">
              <button
                type="button"
                onClick={() => onSelect(step.id)}
                className={`relative flex flex-col items-center gap-1.5 px-3 py-2.5 rounded-xl text-left transition-all shrink-0 snap-start min-w-[7.5rem] sm:min-w-[9rem] ${
                  showNext ? 'institucional-step-pulse' : ''
                }`}
                style={{
                  background: active
                    ? 'rgba(212,175,55,0.15)'
                    : isLight
                      ? '#FFFFFF'
                      : 'rgba(255,255,255,0.03)',
                  border: active
                    ? '1px solid rgba(212,175,55,0.45)'
                    : showNext
                      ? '1px solid rgba(212,175,55,0.55)'
                      : isLight
                        ? '1px solid #EDEDED'
                        : '1px solid rgba(255,255,255,0.06)',
                  boxShadow: active
                    ? '0 0 0 1px rgba(212,175,55,0.12)'
                    : showNext
                      ? '0 0 16px rgba(212,175,55,0.35)'
                      : undefined,
                  color: active ? '#D4AF37' : muted,
                }}
              >
                <div className="flex items-center gap-2 w-full">
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                    style={
                      completo
                        ? { background: 'rgba(34,197,94,0.18)', color: '#22c55e' }
                        : !completo && faltando > 0 && !active
                          ? { background: 'rgba(245,158,11,0.2)', color: '#f59e0b' }
                          : active
                            ? { background: 'rgba(212,175,55,0.25)', color: '#D4AF37' }
                            : {
                                background: isLight
                                  ? 'rgba(0,0,0,0.06)'
                                  : 'rgba(255,255,255,0.08)',
                                color: muted,
                              }
                    }
                  >
                    {completo ? (
                      <Check size={13} strokeWidth={3} />
                    ) : !completo && faltando > 0 && !active ? (
                      faltando
                    ) : (
                      step.number
                    )}
                  </span>
                  <span
                    className="text-sm font-medium truncate hidden sm:inline"
                    style={{ color: active ? '#D4AF37' : title }}
                  >
                    {step.label}
                  </span>
                  <span
                    className="text-sm font-medium truncate sm:hidden"
                    style={{ color: active ? '#D4AF37' : title }}
                  >
                    {step.shortLabel}
                  </span>
                </div>
                {showNext && (
                  <span className="text-[10px] font-semibold tracking-wide" style={{ color: '#D4AF37' }}>
                    Próximo passo
                  </span>
                )}
              </button>

              {!isLast && (
                <div
                  className="w-4 sm:w-8 h-px mx-0.5 sm:mx-1 shrink-0"
                  style={{
                    background: isLight
                      ? 'linear-gradient(90deg,#E0E0E0,#D4AF37,#E0E0E0)'
                      : 'linear-gradient(90deg,rgba(255,255,255,0.08),rgba(212,175,55,0.5),rgba(255,255,255,0.08))',
                  }}
                  aria-hidden
                />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
