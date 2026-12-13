'use client'

import { useEffect } from 'react'
import { Loader2 } from 'lucide-react'
import type { InstitucionalTabId } from '@/lib/institucional-progresso'

type Props = {
  tab: InstitucionalTabId
  isDonoFlow: boolean
  isLight: boolean
  saving?: boolean
  onBack?: () => void
  onPrimary: () => void
  onSkip?: () => void
  /** Quando a etapa atual é a última (ex.: autônomo só com Advogado). */
  isLastStep?: boolean
}

function primaryLabel(
  tab: InstitucionalTabId,
  isDonoFlow: boolean,
  isLastStep?: boolean,
): string {
  if (isLastStep && (tab === 'advogado' || tab === 'escritorio' || tab === 'cargos')) {
    return tab === 'cargos' ? 'Concluir configuração ✓' : 'Salvar e concluir ✓'
  }
  switch (tab) {
    case 'advogado':
      return 'Salvar e continuar'
    case 'escritorio':
      return 'Salvar e continuar → Equipe'
    case 'equipe':
      return isDonoFlow
        ? 'Continuar → Cargos e permissões'
        : 'Voltar ao dashboard'
    case 'cargos':
      return 'Concluir configuração ✓'
  }
}

export function InstitucionalStepFooter({
  tab,
  isDonoFlow,
  isLight,
  saving,
  onBack,
  onPrimary,
  onSkip,
  isLastStep,
}: Props) {
  const showBack = !!onBack
  const showSkip = !!onSkip && (tab === 'equipe' || tab === 'advogado' || tab === 'escritorio')
  const primary = primaryLabel(tab, isDonoFlow, isLastStep)

  useEffect(() => {
    document.body.classList.add('marple-hide-support-fab')
    return () => document.body.classList.remove('marple-hide-support-fab')
  }, [])

  return (
    <div
      data-marple-fixed-actions
      className="marple-fixed-actions sticky bottom-0 z-20 -mx-4 md:-mx-6 px-4 md:px-6 py-3 mt-6"
      style={{
        background: isLight ? 'rgba(248,248,248,0.94)' : 'rgba(8,8,8,0.92)',
        backdropFilter: 'blur(12px)',
        borderTop: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.08)',
        boxShadow: isLight
          ? '0 -8px 24px rgba(0,0,0,0.04)'
          : '0 -8px 24px rgba(0,0,0,0.35)',
        paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      <div className="flex flex-col gap-2.5 w-full min-w-0">
        <button
          type="button"
          onClick={onPrimary}
          disabled={saving}
          className="btn-gold w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-sm sm:text-base font-bold min-h-[48px] text-center leading-snug"
        >
          {saving ? (
            <>
              <Loader2 size={18} className="animate-spin shrink-0" /> Salvando...
            </>
          ) : (
            <span className="break-words">{primary}</span>
          )}
        </button>

        {(showBack || showSkip) && (
          <div className="flex items-stretch justify-between gap-2 flex-wrap w-full min-w-0">
            {showBack ? (
              <button
                type="button"
                onClick={onBack}
                className="px-4 py-2.5 rounded-xl text-sm font-medium transition-opacity hover:opacity-80 shrink-0"
                style={{
                  color: isLight ? '#5E5E5E' : '#9ca3af',
                  border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.1)',
                  background: 'transparent',
                }}
              >
                ← Voltar
              </button>
            ) : (
              <span />
            )}
            {showSkip ? (
              <button
                type="button"
                onClick={onSkip}
                className="text-xs font-medium underline-offset-2 hover:underline px-2 py-2.5 text-right break-words min-w-0 ml-auto"
                style={{ color: isLight ? '#8A8A8A' : '#777' }}
              >
                Pular por enquanto
              </button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
