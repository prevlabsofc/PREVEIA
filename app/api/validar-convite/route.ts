
import { supabaseAdmin } from '@/lib/supabase/admin'
import { OFFICE_INVITE_LINK_TTL_MINUTES } from '@/lib/office-invites'
import { rotuloPapel } from '@/lib/papeis/rotulos'

export const runtime = 'nodejs'

// Service role: quem abre o link ainda não está autenticado.
export async function GET(req: Request) {
  try {
    const codigo = (new URL(req.url).searchParams.get('codigo') || '').trim()
    if (!codigo || codigo.length > 64) {
      return Response.json({ valido: false, motivo: 'invalido' })
    }

    const { data: invite } = await supabaseAdmin
      .from('office_invites')
      .select('*')
      .eq('code', codigo)
      .maybeSingle()

    if (!invite) return Response.json({ valido: false, motivo: 'invalido' })
    if (invite.status === 'revogado' || invite.revoked_at) {
      return Response.json({ valido: false, motivo: 'revogado' })
    }
    if (invite.used || invite.status === 'aceito') {
      return Response.json({ valido: false, motivo: 'usado' })
    }
    if (invite.expires_at && new Date(invite.expires_at).getTime() < Date.now()) {
      await supabaseAdmin
        .from('office_invites')
        .update({ status: 'expirado' })
        .eq('code', invite.code)
      return Response.json({ valido: false, motivo: 'expirado' })
    }

    const [escritorio, convidadoPor, cargo] = await Promise.all([
      nomeDoEscritorio(invite.office_id),
      nomeDoConvidador(invite.created_by),
      nomeDoCargo(invite.office_id, invite.role_id),
    ])

    const inviteType = invite.invite_type === 'email' ? 'email' : 'link'
    const validadeTexto =
      inviteType === 'link'
        ? `Expira em ${OFFICE_INVITE_LINK_TTL_MINUTES} min (a partir da geração)`
        : 'Válido até ser aceito ou revogado'

    return Response.json({
      valido: true,
      escritorio,
      office_id: invite.office_id,
      role_id: invite.role_id || null,
      cargo,
      convidado_por: convidadoPor,
      expires_at: invite.expires_at || null,
      invite_type: inviteType,
      email: invite.email || null,
      validade_texto: validadeTexto,
    })
  } catch {
    return Response.json({ valido: false, motivo: 'invalido' })
  }
}

async function nomeDoEscritorio(officeId: string | null): Promise<string | null> {
  if (!officeId) return null

  const { data: office } = await supabaseAdmin
    .from('offices')
    .select('nome')
    .eq('id', officeId)
    .maybeSingle()
  if (office?.nome) return office.nome.trim()

  const { data: dono } = await supabaseAdmin
    .from('lawyers')
    .select('name, office_name')
    .eq('id', officeId)
    .maybeSingle()
  if (dono) return dono.office_name?.trim() || dono.name?.trim() || null

  const { data: fallback } = await supabaseAdmin
    .from('lawyers')
    .select('name, office_name')
    .eq('office_id', officeId)
    .eq('office_role', 'owner')
    .limit(1)
    .maybeSingle()

  return fallback?.office_name?.trim() || fallback?.name?.trim() || null
}

async function nomeDoConvidador(createdBy: string | null): Promise<string | null> {
  if (!createdBy) return null
  const { data } = await supabaseAdmin
    .from('lawyers')
    .select('name, email')
    .eq('id', createdBy)
    .maybeSingle()
  if (!data) return null
  return data.name?.trim() || data.email?.trim() || null
}

async function nomeDoCargo(
  officeId: string | null,
  roleId: string | null,
): Promise<string> {
  if (roleId) {
    const { data } = await supabaseAdmin
      .from('office_roles')
      .select('nome')
      .eq('id', roleId)
      .maybeSingle()
    if (data?.nome?.trim()) return rotuloPapel(data.nome.trim())
  }
  if (officeId) {
    const { data } = await supabaseAdmin
      .from('office_roles')
      .select('nome')
      .eq('office_id', officeId)
      .ilike('nome', 'advogado')
      .limit(1)
      .maybeSingle()
    if (data?.nome?.trim()) return data.nome.trim()
  }
  return 'Advogado'
}
