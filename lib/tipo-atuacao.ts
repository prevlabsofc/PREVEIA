/**
 * Helpers para persistir tipo_atuacao (offices) alinhado com atuo_sem_sociedade (lawyers).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { logoEscritorioUsuario, type TipoAtuacao } from '@/lib/escritorio'

export async function aplicarTipoAtuacao(
  supabase: SupabaseClient,
  opts: {
    officeId: string
    lawyerId: string
    tipo: TipoAtuacao
    /** Marca a etapa de onboarding como concluída. */
    onboardingConcluido?: boolean
    /** Patch extra no office (ex.: nome, endereço). */
    officePatch?: Record<string, unknown>
    /** Nome do advogado — usado como nome institucional no modo autônomo. */
    nomeAdvogado?: string | null
  },
): Promise<{ error: string | null }> {
  const {
    officeId,
    lawyerId,
    tipo,
    onboardingConcluido,
    officePatch,
    nomeAdvogado,
  } = opts

  const patch: Record<string, unknown> = {
    ...(officePatch || {}),
    tipo_atuacao: tipo,
  }
  if (onboardingConcluido !== undefined) {
    patch.onboarding_escritorio_concluido = onboardingConcluido
  }
  if (tipo === 'autonomo' && nomeAdvogado) {
    patch.nome = String(nomeAdvogado).trim() || patch.nome
  }

  const [{ data: lawLogoRow }, { data: ofLogoRow }] = await Promise.all([
    supabase.from('lawyers').select('logo_url').eq('id', lawyerId).maybeSingle(),
    supabase.from('offices').select('logo_url').eq('id', officeId).maybeSingle(),
  ])
  const logoAdvAtual = logoEscritorioUsuario(lawLogoRow?.logo_url)
  const logoOfAtual = logoEscritorioUsuario(ofLogoRow?.logo_url)

  // Autônomo → escritório com equipe: leva a logo do advogado para offices.logo_url
  // se o escritório ainda não tiver logo própria.
  if (tipo === 'escritorio' && !logoEscritorioUsuario(String(patch.logo_url || ''))) {
    if (logoAdvAtual && !logoOfAtual) {
      patch.logo_url = logoAdvAtual
    }
  }

  let { error } = await supabase.from('offices').update(patch).eq('id', officeId)
  if (error && /tipo_atuacao|onboarding_escritorio_concluido/i.test(error.message || '')) {
    const {
      tipo_atuacao: _t,
      onboarding_escritorio_concluido: _o,
      ...legacy
    } = patch
    const retry = await supabase.from('offices').update(legacy).eq('id', officeId)
    error = retry.error
  }
  if (error) return { error: error.message }

  const lawyerPatch: Record<string, unknown> = {
    atuo_sem_sociedade: tipo === 'autonomo',
  }
  if (tipo === 'autonomo' && nomeAdvogado) {
    lawyerPatch.office_name = String(nomeAdvogado).trim()
  } else if (tipo === 'escritorio' && officePatch?.nome) {
    lawyerPatch.office_name = String(officePatch.nome).trim()
  }
  // Escritório → autônomo: se o advogado não tem logo, copia a do escritório
  // para lawyers.logo_url (campo passa a ser editado na aba Advogado).
  if (tipo === 'autonomo' && !logoAdvAtual && logoOfAtual) {
    lawyerPatch.logo_url = logoOfAtual
  }

  const upd = await supabase.from('lawyers').update(lawyerPatch).eq('id', lawyerId)
  if (upd.error && /atuo_sem_sociedade/i.test(upd.error.message || '')) {
    delete lawyerPatch.atuo_sem_sociedade
    const retry = await supabase.from('lawyers').update(lawyerPatch).eq('id', lawyerId)
    return { error: retry.error?.message || null }
  }
  return { error: upd.error?.message || null }
}

/** Conta membros ativos além do próprio usuário (para bloquear troca → autônomo). */
export async function contarOutrosMembrosAtivos(
  supabase: SupabaseClient,
  officeId: string,
  meId: string,
): Promise<number> {
  const { data } = await supabase
    .from('office_members')
    .select('lawyer_id')
    .eq('office_id', officeId)
  return (data || []).filter((m) => m.lawyer_id !== meId).length
}
