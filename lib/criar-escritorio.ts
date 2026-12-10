/**
 * Cria escritório + membership para um advogado recém-cadastrado (dono)
 * ou vincula um convidado a um office existente.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { officeRoleToLegacy, type OfficeMemberRole } from '@/lib/escritorio'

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
    })
    .select('id')
    .single()

  if (officeErr || !office?.id) {
    return { officeId: null, error: officeErr?.message || 'Falha ao criar escritório' }
  }

  const { error: memErr } = await supabase.from('office_members').insert({
    office_id: office.id,
    lawyer_id: lawyer.id,
    role: 'dono' satisfies OfficeMemberRole,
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
): Promise<{ error: string | null }> {
  // Sai de memberships anteriores (escritório solo, etc.)
  await supabase.from('office_members').delete().eq('lawyer_id', lawyerId)

  const { error: memErr } = await supabase.from('office_members').insert({
    office_id: officeId,
    lawyer_id: lawyerId,
    role,
  })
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
