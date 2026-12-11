'use client'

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
}: Props) {
  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'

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
      />
      <GlassCard intensity={0.3} style={{ padding: 28 }}>
        <h2 className="font-bold mb-1" style={{ color: title }}>
          OABs e regiões
        </h2>
        <p className="text-xs mb-4" style={{ color: muted }}>
          Mesmos dados da aba Profissional em Ajustes.
        </p>
        <OabsERegioes
          lawyerId={String(me.id)}
          trfsAtuacaoInicial={(me.trfs_atuacao as string[]) || []}
          isLight={isLight}
        />
      </GlassCard>
    </div>
  )
}
