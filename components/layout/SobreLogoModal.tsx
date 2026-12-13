'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createClientComponentClient } from '@/lib/supabase/client'
import { useEscapeKey } from '@/lib/use-escape-key'
import { useLawyerProfileOptional } from '@/components/providers/ProfileProvider'
import { useOfficeScopeOptional } from '@/components/providers/OfficeProvider'
import {
  OFFICE_UPDATED_EVENT,
  PROFILE_UPDATED_EVENT,
} from '@/lib/perfil/profile-events'
import {
  carregarSobreParaLogo,
  SOBRE_LOAD_TIMEOUT_MS,
} from '@/lib/sobre-escritorio/carregar'
import type { SobreCardDados } from '@/lib/sobre-escritorio/types'
import { SobreEscritorioCard } from '@/components/layout/SobreEscritorioCard'
import { SobreMarpleModal } from '@/components/layout/SobreMarpleModal'
import { isTipoAutonomo } from '@/lib/escritorio'

type Props = {
  open: boolean
  isLight?: boolean
  onClose: () => void
}

type View = 'loading' | 'card' | 'marple'

/**
 * Clique na logo: tenta card do escritório/autônomo; se vazio/falha/timeout → Marple.
 */
export function SobreLogoModal({ open, isLight, onClose }: Props) {
  const profile = useLawyerProfileOptional()
  const officeScope = useOfficeScopeOptional()
  const lawyer = profile?.lawyer ?? null
  const [view, setView] = useState<View>('loading')
  const [card, setCard] = useState<SobreCardDados | null>(null)
  const [forceMarple, setForceMarple] = useState(false)
  const genRef = useRef(0)

  const closeAll = useCallback(() => {
    setForceMarple(false)
    setCard(null)
    setView('loading')
    onClose()
  }, [onClose])

  useEscapeKey(open, closeAll)

  const load = useCallback(async () => {
    const gen = ++genRef.current
    setView('loading')
    setCard(null)
    setForceMarple(false)

    if (!lawyer?.id) {
      if (gen === genRef.current) setView('marple')
      return
    }

    const office = officeScope?.currentOffice
    const autonomo = isTipoAutonomo(
      office,
      (lawyer as { atuo_sem_sociedade?: boolean | null }).atuo_sem_sociedade === true,
    )

    const supabase = createClientComponentClient()
    const result = await carregarSobreParaLogo(supabase, {
      lawyerId: lawyer.id,
      officeId: office?.id || lawyer.office_id || null,
      atuoSemSociedade: autonomo,
      timeoutMs: SOBRE_LOAD_TIMEOUT_MS,
    })

    if (gen !== genRef.current) return

    if (result.kind === 'card') {
      setCard(result.dados)
      setView('card')
    } else {
      setView('marple')
    }
  }, [lawyer, officeScope?.currentOffice])

  useEffect(() => {
    if (!open) return
    void load()
  }, [open, load])

  // Recarrega card aberto após salvar em Configurações
  useEffect(() => {
    if (!open) return
    function onRefresh() {
      void load()
    }
    window.addEventListener(OFFICE_UPDATED_EVENT, onRefresh)
    window.addEventListener(PROFILE_UPDATED_EVENT, onRefresh)
    return () => {
      window.removeEventListener(OFFICE_UPDATED_EVENT, onRefresh)
      window.removeEventListener(PROFILE_UPDATED_EVENT, onRefresh)
    }
  }, [open, load])

  if (!open) return null

  if (forceMarple || view === 'marple') {
    return (
      <SobreMarpleModal
        open
        isLight={isLight}
        onClose={closeAll}
      />
    )
  }

  if (view === 'card' && card) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(12px)' }}
        onClick={closeAll}
        data-testid="sobre-escritorio-modal"
      >
        <SobreEscritorioCard
          dados={card}
          isLight={isLight}
          onClose={closeAll}
          onAbrirMarple={() => setForceMarple(true)}
        />
      </div>
    )
  }

  // loading curto — se passar do timeout, carregarSobreParaLogo já cai em marple
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(12px)' }}
      onClick={closeAll}
      data-testid="sobre-logo-loading"
    >
      <div
        className="rounded-2xl px-6 py-4 text-sm"
        style={{
          background: isLight ? '#fff' : '#0A0A0A',
          border: '1px solid rgba(212,175,55,0.25)',
          color: isLight ? '#5E5E5E' : '#9ca3af',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        Carregando…
      </div>
    </div>
  )
}
