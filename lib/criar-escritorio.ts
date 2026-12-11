/**
 * Cria escritório + membership para um advogado recém-cadastrado (dono)
 * ou vincula um convidado a um office existente.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { officeRoleToLegacy, type OfficeMemberRole } from '@/lib/escritorio'
import { ensureDefaultRoles } from '@/lib/permissions/office-roles'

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

async function roleIdPorNome(
  supabase: SupabaseClient,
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
  supabase: SupabaseClient,
  lawyer: LawyerSeed,
): Promise<{ officeId: string | null; error: string | null }> {
  const nome =
    String(lawyer.office_name || '').trim() ||
    String(lawyer.name || '').trim() ||
    'Escritório'

  const { data: office, error: officeErr } = await supabase
    .from('offices')
    .insert({
      nome,
      logo_url: lawyer.logo_url || null,
      cep: lawyer.cep || null,
      cidade: lawyer.cidade || null,
      uf: lawyer.estado || null,
      email_intimacao: lawyer.email || null,
      email_comercial: lawyer.email || null,
      telefone: lawyer.phone || lawyer.whatsapp || null,
      logradouro: lawyer.endereco || null,
      owner_id: lawyer.id,
      team_name: 'Equipe',
    })
    .select('id')
    .single()

  if (officeErr || !office?.id) {
    return { officeId: null, error: officeErr?.message || 'Falha ao criar escritório' }
  }

  await ensureDefaultRoles(supabase, office.id)
  const ceoId = await roleIdPorNome(supabase, office.id, 'CEO / Dono')

  const { error: memErr } = await supabase.from('office_members').insert({
    office_id: office.id,
    lawyer_id: lawyer.id,
    role: 'dono' satisfies OfficeMemberRole,
    role_id: ceoId,
  })
  if (memErr) {
    return { officeId: office.id, error: memErr.message }
  }

  const { error: updErr } = await supabase
    .from('lawyers')
    .update({ office_id: office.id, office_role: 'owner' })
    .eq('id', lawyer.id)

  return { officeId: office.id, error: updErr?.message || null }
}

export async function vincularAoEscritorio(
  supabase: SupabaseClient,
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
  if (memErr) return { error: memErr.message }

  const { error: updErr } = await supabase
    .from('lawyers')
    .update({
      office_id: officeId,
      office_role: officeRoleToLegacy(role),
    })
    .eq('id', lawyerId)

  return { error: updErr?.message || null }
}
