/**
 * Carrega dados públicos/perfil de um membro do escritório.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { MembroPerfil } from '@/components/institucional/MembroPerfilPanel'
import { isGestaoRole } from '@/lib/escritorio'
import { nomeExibicao } from '@/lib/nome-exibicao'
import { parecePapelSocioFundador, rotuloPapel } from '@/lib/papeis/rotulos'

export type ViewerPerfilCaps = {
  isSelf: boolean
  /** Sócio fundador ou Gestor — pode ver apresentação e dados de gestão. */
  podeApresentar: boolean
  /** Self ou dono — pode ver WhatsApp/e-mail sensível no painel. */
  podeVerContatoSensivel: boolean
  isDono: boolean
  isGestor: boolean
}

export function capsDoViewer(opts: {
  viewerId: string
  targetId: string
  viewerIsDono: boolean
  viewerRole?: string | null
  viewerRoleNome?: string | null
}): ViewerPerfilCaps {
  const isSelf = opts.viewerId === opts.targetId
  const isDono = opts.viewerIsDono
  const roleNome = (opts.viewerRoleNome || '').toLowerCase()
  const isGestor =
    isGestaoRole(opts.viewerRole) ||
    roleNome.includes('gestor') ||
    parecePapelSocioFundador(opts.viewerRoleNome)
  return {
    isSelf,
    isDono,
    isGestor,
    podeApresentar: isSelf || isDono || isGestor,
    podeVerContatoSensivel: isSelf || isDono,
  }
}

export async function carregarMembroPerfil(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: SupabaseClient<any, any, any>,
  lawyerId: string,
  officeId?: string | null
): Promise<MembroPerfil | null> {
  const { data: law } = await db
    .from('lawyers')
    .select(
      'id, name, email, whatsapp, phone, oab_number, oab_uf, selfie_url, logo_url, office_id, office_name'
    )
    .eq('id', lawyerId)
    .maybeSingle()
  if (!law) return null

  const oid = officeId || (law.office_id as string | null)
  let mem: {
    display_name?: string | null
    role?: string | null
    role_id?: string | null
    joined_at?: string | null
    created_at?: string | null
  } | null = null
  let officeNome: string | null = (law.office_name as string) || null
  let teamName: string | null = null
  let roleNome: string | null = null
  let roleCor: string | null = null

  if (oid) {
    const [{ data: membership }, { data: office }] = await Promise.all([
      db
        .from('office_members')
        .select('display_name, role, role_id, joined_at, created_at')
        .eq('office_id', oid)
        .eq('lawyer_id', lawyerId)
        .maybeSingle(),
      db.from('offices').select('id, nome, team_name').eq('id', oid).maybeSingle(),
    ])
    mem = membership
    officeNome = (office?.nome as string) || officeNome
    teamName = (office?.team_name as string) || null
    if (membership?.role_id) {
      const { data: role } = await db
        .from('office_roles')
        .select('nome, cor')
        .eq('id', membership.role_id)
        .maybeSingle()
      roleNome = (role?.nome as string) || null
      roleCor = (role?.cor as string) || null
    }
  }

  const { data: oabs } = await db
    .from('lawyer_oabs')
    .select('numero, uf, is_principal')
    .eq('lawyer_id', lawyerId)

  return {
    lawyer_id: law.id,
    name: law.name || '',
    display_name: mem?.display_name || null,
    email: law.email || '',
    whatsapp: law.whatsapp || law.phone || null,
    selfie_url: law.selfie_url || null,
    logo_url: law.logo_url || null,
    oab_number: law.oab_number || '',
    oab_uf: law.oab_uf || '',
    oabs: (oabs || []).map((o) => ({
      numero: String(o.numero || ''),
      uf: String(o.uf || ''),
      principal: !!o.is_principal,
    })),
    role: mem?.role === 'dono' ? 'dono' : 'advogado',
    role_id: mem?.role_id || null,
    role_nome: roleNome ? rotuloPapel(roleNome) : null,
    role_cor: roleCor,
    joined_at: mem?.joined_at || mem?.created_at || null,
    office_nome: officeNome,
    team_name: teamName,
  }
}

export function nomeMembroExibicao(membro: MembroPerfil, officeName?: string) {
  return nomeExibicao({
    display_name: membro.display_name,
    name: membro.name,
    email: membro.email,
    office_name: officeName || membro.office_nome,
  })
}
