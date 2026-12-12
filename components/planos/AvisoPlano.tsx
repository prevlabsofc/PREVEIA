'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, X } from 'lucide-react'
import {
  consumoDeveParar,
  fetchConsumoComLimite,
  resetConsumoTentativas,
} from '@/lib/planos/consumo-fetch'
import { ehAcessoBloqueadoPorTrial } from '@/lib/planos/plano-efetivo'
import { useOfficeScope } from '@/components/office/OfficeProvider'
import { isAllOfficesSelection } from '@/lib/office-scope'

const CONSUMO_KEY = 'aviso-plano'
const DISMISS_KEY = 'marple_aviso_plano_dismiss'

type Props = {
  isLight?: boolean
}

/**
 * Banner de largura total no topo da área de conteúdo quando o plano efetivo
 * é teste vencido. Nunca colocar o texto longo na sidebar estreita —
 * lá o ConsumoSidebar mostra só ícone + tooltip quando recolhida.
 *
 * Exportado para a IA Geral (e outras telas) encaixarem sem duplicar a regra.
 */
export function AvisoPlano({ isLight }: Props) {
  const [visivel, setVisivel] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const { selectedOfficeId } = useOfficeScope()

  const officeIdEfetivo =
    selectedOfficeId && !isAllOfficesSelection(selectedOfficeId)
      ? selectedOfficeId
      : null

  const carregar = useCallback(async () => {
    if (typeof window !== 'undefined' && sessionStorage.getItem(DISMISS_KEY)) {
      setDismissed(true)
      setVisivel(false)
      return
    }
    if (consumoDeveParar(CONSUMO_KEY)) return
    try {
      const officeHeader = officeIdEfetivo
        ? { 'x-office-id': officeIdEfetivo }
        : undefined
      const result = await fetchConsumoComLimite(CONSUMO_KEY, {
        headers: officeHeader,
        officeId: officeIdEfetivo,
      })
      if (!result?.ok || result.data?.indisponivel) return
      const data = result.data as {
        trialExpirado?: boolean
        plan?: string
        planId?: string
      }
      setVisivel(
        ehAcessoBloqueadoPorTrial({
          planId: data.planId ?? data.plan,
          plan: data.plan,
          trialExpirado: data.trialExpirado,
        }),
      )
    } catch {
      /* silencioso */
    }
  }, [officeIdEfetivo])

  useEffect(() => {
    resetConsumoTentativas(CONSUMO_KEY)
    void carregar()
    function onRefresh() {
      resetConsumoTentativas(CONSUMO_KEY)
      void carregar()
    }
    window.addEventListener('marple:consumo-refresh', onRefresh)
    return () => window.removeEventListener('marple:consumo-refresh', onRefresh)
  }, [carregar])

  function fechar() {
    setDismissed(true)
    setVisivel(false)
    try {
      sessionStorage.setItem(DISMISS_KEY, '1')
    } catch {
      /* ignore */
    }
  }

  if (dismissed || !visivel) return null

  const bg = isLight ? '#FEF2F2' : 'rgba(239,68,68,0.12)'
  const border = isLight ? 'rgba(239,68,68,0.35)' : 'rgba(239,68,68,0.4)'
  const text = isLight ? '#991B1B' : '#FECACA'
  const muted = isLight ? '#B91C1C' : '#FCA5A5'

  return (
    <div
      role="alert"
      data-aviso-plano
      className="flex-shrink-0 w-full px-3 sm:px-4 md:px-6 pt-2"
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 rounded-xl px-3 sm:px-4 py-2.5"
        style={{ background: bg, border: `1px solid ${border}` }}
      >
        <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
          <AlertTriangle
            size={16}
            className="flex-shrink-0 mt-0.5 sm:mt-0"
            style={{ color: '#EF4444' }}
          />
          <p className="text-sm leading-snug min-w-0" style={{ color: text }}>
            <span className="font-semibold">Teste encerrado.</span>{' '}
            <span style={{ color: muted }}>
              Seus dados permanecem salvos. Assine um plano para continuar usando a IA.
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
          <Link
            href="/assinatura"
            className="inline-flex h-8 items-center rounded-lg px-3 text-xs font-bold"
            style={{
              background: 'linear-gradient(135deg, #D4AF37, #F0D060)',
              color: '#111',
            }}
          >
            Ver planos
          </Link>
          <button
            type="button"
            onClick={fechar}
            aria-label="Fechar aviso"
            className="p-1.5 rounded-lg"
            style={{ color: muted }}
          >
            <X size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}

/** Alias legado — preferir `AvisoPlano`. */
export { AvisoPlano as TrialExpiradoBanner }
