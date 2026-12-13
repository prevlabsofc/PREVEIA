/**
 * Helpers para persistir tipo_atuacao (offices) alinhado com atuo_sem_sociedade (lawyers).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { logoEscritorioUsuario, type TipoAtuacao } from '@/lib/escritorio'
import { salvarEscritorioRpc } from '@/lib/salvar-escritorio'

export async function aplicarTipoAtuacao(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, 'public', any>,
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
  // Nome explícito (ex.: "Escritório de Maria") prevalece sobre o nome cru do advogado.
  const nomeExplicito =
    officePatch && officePatch.nome != null ? String(officePatch.nome).trim() : ''
  if (tipo === 'autonomo') {
    const adv = nomeAdvogado ? String(nomeAdvogado).trim() : ''
    if (nomeExplicito) patch.nome = nomeExplicito
    else if (adv) patch.nome = adv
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

  const { error } = await salvarEscritorioRpc(supabase, patch)
  if (error) return { error }

  const lawyerPatch: Record<string, unknown> = {
    atuo_sem_sociedade: tipo === 'autonomo',
  }
  const nomeInstitucional = String(patch.nome || '').trim()
  if (nomeInstitucional) {
    lawyerPatch.office_name = nomeInstitucional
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
    return { error: retry.error ? 'Não foi possível atualizar seus dados.' : null }
  }
  return { error: upd.error ? 'Não foi possível atualizar seus dados.' : null }
}

/** Conta membros ativos além do próprio usuário (para bloquear troca → autônomo). */
export async function contarOutrosMembrosAtivos(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, 'public', any>,
  officeId: string,
  meId: string,
): Promise<number> {
  const { data } = await supabase
    .from('office_members')
    .select('lawyer_id')
    .eq('office_id', officeId)
  return (data || []).filter((m) => m.lawyer_id !== meId).length
}
