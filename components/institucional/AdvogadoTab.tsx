'use client'

import { useEffect, useRef } from 'react'
import { MeusDadosTab } from '@/components/configuracoes/MeusDadosTab'
import { OabsERegioes } from '@/components/configuracoes/OabsERegioes'
import { GlassCard } from '@/components/GlassCard'
import type { SupabaseClient } from '@supabase/supabase-js'

type Props = {
  me: Record<string, unknown>
  form: Record<string, unknown>
  set: (k: string, v: unknown) => void
  setForm: React.Dispatch<React.SetStateAction<Record<string, unknown>>>
  supabase: SupabaseClient
  isLight: boolean
  hideSalvar?: boolean
  onBindSalvar?: (fn: () => Promise<boolean>) => void
  highlightCampo?: string | null
  /** Exibe campo de logo (lawyers.logo_url) — só escritório autônomo. */
  showLogo?: boolean
  /** Espelha logo em offices.logo_url (autônomo). */
  mirrorOfficeId?: string | null
}

/** Reaproveita Meus dados + OABs (mesmos componentes de Ajustes). */
export function AdvogadoTab({
  me,
  form,
  set,
  setForm,
  supabase,
  isLight,
  hideSalvar,
  onBindSalvar,
  highlightCampo,
  showLogo,
  mirrorOfficeId,
}: Props) {
  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const oabRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (highlightCampo !== 'oab' || !oabRef.current) return
    oabRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    oabRef.current.classList.add('ring-2', 'ring-[#D4AF37]', 'rounded-2xl')
    const t = setTimeout(
      () => oabRef.current?.classList.remove('ring-2', 'ring-[#D4AF37]', 'rounded-2xl'),
      2500,
    )
    return () => clearTimeout(t)
  }, [highlightCampo])

  return (
    <div className="space-y-6">
      <MeusDadosTab
        me={me}
        form={form}
        set={set}
        setForm={setForm}
        supabase={supabase}
        isLight={isLight}
        hideSalvar={hideSalvar}
        onBindSalvar={onBindSalvar}
        highlightCampo={highlightCampo === 'oab' ? null : highlightCampo}
        showLogo={showLogo}
        mirrorOfficeId={mirrorOfficeId}
      />
      <div ref={oabRef}>
      <GlassCard intensity={0.3} style={{ padding: 28 }}>
        <h2 className="font-bold mb-1" style={{ color: title }}>
          OABs
        </h2>
        <p className="text-xs mb-4" style={{ color: muted }}>
          Mesmos dados da aba Profissional em Ajustes.
        </p>
        <OabsERegioes
          lawyerId={String(me.id)}
          isLight={isLight}
        />
      </GlassCard>
      </div>
    </div>
  )
}
