'use client'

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
}

function primaryLabel(tab: InstitucionalTabId, isDonoFlow: boolean): string {
  switch (tab) {
    case 'escritorio':
      return 'Salvar e continuar → Advogado'
    case 'advogado':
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
}: Props) {
  const showBack = !!onBack
  const showSkip = tab === 'equipe' && isDonoFlow && !!onSkip
  const primary = primaryLabel(tab, isDonoFlow)

  return (
    <div
      className="sticky bottom-0 z-20 -mx-4 md:-mx-6 px-4 md:px-6 py-3 mt-6"
      style={{
        background: isLight ? 'rgba(248,248,248,0.94)' : 'rgba(8,8,8,0.92)',
        backdropFilter: 'blur(12px)',
        borderTop: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.08)',
        boxShadow: isLight
          ? '0 -8px 24px rgba(0,0,0,0.04)'
          : '0 -8px 24px rgba(0,0,0,0.35)',
      }}
    >
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          {showBack ? (
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2.5 rounded-xl text-sm font-medium transition-opacity hover:opacity-80"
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
        </div>

        <div className="flex items-center gap-3 ml-auto flex-wrap justify-end">
          {showSkip && (
            <button
              type="button"
              onClick={onSkip}
              className="text-xs font-medium underline-offset-2 hover:underline px-2 py-2"
              style={{ color: isLight ? '#8A8A8A' : '#777' }}
            >
              Pular por enquanto
            </button>
          )}
          <button
            type="button"
            onClick={onPrimary}
            disabled={saving}
            className="btn-gold flex items-center justify-center gap-2 px-5 sm:px-7 py-3.5 rounded-xl text-sm sm:text-base font-bold min-h-[48px]"
          >
            {saving ? (
              <>
                <Loader2 size={18} className="animate-spin" /> Salvando...
              </>
            ) : (
              primary
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
