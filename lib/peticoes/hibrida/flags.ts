/**
 * Feature flags de petição híbrida (tabela feature_flags).
 * Desligadas por padrão — ligar no Admin após aprovação no modo comparação.
 */

import { createAdminClient } from '@/lib/supabase/admin'
import { FLAG_PETICAO_HIBRIDA_SM_RURAL } from '@/lib/peticoes/hibrida/blocos-sm-rural'

function admin() {
  return createAdminClient()
}

export async function flagHabilitada(chave: string): Promise<boolean> {
  try {
    const { data, error } = await admin()
      .from('feature_flags')
      .select('enabled')
      .eq('chave', chave)
      .maybeSingle()
    if (error || !data) return false
    return data.enabled === true
  } catch {
    return false
  }
}

export async function peticaoHibridaSmRuralAtiva(): Promise<boolean> {
  return flagHabilitada(FLAG_PETICAO_HIBRIDA_SM_RURAL)
}

export async function listarFeatureFlags() {
  const { data, error } = await admin()
    .from('feature_flags')
    .select('*')
    .order('chave')
  if (error) throw error
  return data || []
}

export async function setFeatureFlag(
  chave: string,
  enabled: boolean,
  updatedBy?: string | null,
) {
  const { error } = await admin()
    .from('feature_flags')
    .upsert(
      {
        chave,
        enabled,
        updated_at: new Date().toISOString(),
        updated_by: updatedBy ?? null,
      },
      { onConflict: 'chave' },
    )
  if (error) throw error
}
