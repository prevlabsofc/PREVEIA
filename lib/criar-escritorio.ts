/**
 * Cria escritório + membership para um advogado recém-cadastrado (dono)
 * ou vincula um convidado a um office existente.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  officeRoleToLegacy,
  type OfficeMemberRole,
  type TipoAtuacao,
} from '@/lib/escritorio'
import { ensureDefaultRoles } from '@/lib/permissions/office-roles'
import { salvarEscritorioRpc } from '@/lib/salvar-escritorio'
import { garantirClienteExemplo } from '@/lib/cliente-exemplo'

type LawyerSeed = {
  id: string
  name?: string | null
  email?: string | null
  office_name?: string | null
  logo_url?: string | null
  cep?: string | null
  cidade?: string | null
  estado?: string | null
  phone?: string | null
  whatsapp?: string | null
  endereco?: string | null
}

export type CriarEscritorioOpts = {
  tipo_atuacao?: TipoAtuacao
  /** false = ainda precisa da etapa "Como você atua?" */
  onboarding_escritorio_concluido?: boolean
}

async function roleIdPorNome(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, 'public', any>,
  officeId: string,
  nome: string,
): Promise<string | null> {
  const { data } = await supabase
    .from('office_roles')
    .select('id')
    .eq('office_id', officeId)
    .ilike('nome', nome)
    .maybeSingle()
  return (data?.id as string) || null
}

export async function criarEscritorioParaDono(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, 'public', any>,
  lawyer: LawyerSeed,
  opts?: CriarEscritorioOpts,
): Promise<{ officeId: string | null; error: string | null }> {
  const tipo: TipoAtuacao = opts?.tipo_atuacao || 'autonomo'
  const onboardingConcluido = opts?.onboarding_escritorio_concluido === true
  const nome =
    String(lawyer.office_name || '').trim() ||
    String(lawyer.name || '').trim() ||
    (tipo === 'autonomo' ? 'Advogado' : 'Escritório')

  const { data: office, error: officeErr } = await salvarEscritorioRpc(supabase, {
    nome,
    logo_url: lawyer.logo_url || null,
    cep: lawyer.cep || null,
    cidade: lawyer.cidade || null,
    uf: lawyer.estado || null,
    email_intimacao: lawyer.email || null,
    email_comercial: lawyer.email || null,
    telefone: lawyer.phone || lawyer.whatsapp || null,
    logradouro: lawyer.endereco || null,
    team_name: 'Equipe',
    tipo_atuacao: tipo,
    onboarding_escritorio_concluido: onboardingConcluido,
  })

  if (officeErr || !office?.id) {
    return { officeId: null, error: officeErr || 'Não foi possível criar o escritório.' }
  }

  // Idempotente — a RPC já chama ensure_office_default_roles quando disponível
  await ensureDefaultRoles(supabase, office.id)
  const ceoId = await roleIdPorNome(supabase, office.id, 'CEO / Dono')
  if (ceoId) {
    await supabase
      .from('office_members')
      .update({ role_id: ceoId, role: 'dono' satisfies OfficeMemberRole })
      .eq('office_id', office.id)
      .eq('lawyer_id', lawyer.id)
  }

  const lawyerPatch: Record<string, unknown> = {
    office_id: office.id,
    office_role: 'owner',
    atuo_sem_sociedade: tipo === 'autonomo',
  }
  if (tipo === 'autonomo' && String(lawyer.name || '').trim()) {
    lawyerPatch.office_name = String(lawyer.name).trim()
  } else {
    lawyerPatch.office_name = nome
  }

  const { error: updErr } = await supabase
    .from('lawyers')
    .update(lawyerPatch)
    .eq('id', lawyer.id)

  if (updErr && /atuo_sem_sociedade/i.test(updErr.message || '')) {
    delete lawyerPatch.atuo_sem_sociedade
    const retry = await supabase.from('lawyers').update(lawyerPatch).eq('id', lawyer.id)
    if (retry.error) {
      return { officeId: office.id, error: 'Não foi possível vincular o escritório.' }
    }
  } else if (updErr) {
    return { officeId: office.id, error: 'Não foi possível vincular o escritório.' }
  }

  // PROMPT Y — cliente fictício de exemplo (não conta em cotas)
  try {
    await garantirClienteExemplo(supabase, {
      lawyerId: lawyer.id,
      officeId: office.id,
    })
  } catch (e) {
    console.error('[criar-escritorio] cliente exemplo:', e)
  }

  return {
    officeId: office.id,
    error: null,
  }
}

export async function vincularAoEscritorio(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, 'public', any>,
  lawyerId: string,
  officeId: string,
  role: OfficeMemberRole = 'advogado',
  roleId?: string | null,
): Promise<{ error: string | null }> {
  // Multi-escritório: não remove memberships de outros offices.
  let resolvedRoleId = roleId ?? null
  if (!resolvedRoleId) {
    await ensureDefaultRoles(supabase, officeId)
    resolvedRoleId =
      role === 'dono' || role === 'gestor'
        ? await roleIdPorNome(
            supabase,
            officeId,
            role === 'gestor' ? 'Gestor' : 'CEO / Dono',
          )
        : await roleIdPorNome(supabase, officeId, 'Advogado')
  }

  const { error: memErr } = await supabase.from('office_members').upsert(
    {
      office_id: officeId,
      lawyer_id: lawyerId,
      role,
      role_id: resolvedRoleId,
    },
    { onConflict: 'office_id,lawyer_id' },
  )
  if (memErr) return { error: 'Não foi possível vincular ao escritório.' }

  const { error: updErr } = await supabase
    .from('lawyers')
    .update({
      office_id: officeId,
      office_role: officeRoleToLegacy(role),
    })
    .eq('id', lawyerId)

  return { error: updErr ? 'Não foi possível vincular ao escritório.' : null }
}
