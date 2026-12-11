import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)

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
        .eq('id', invite.id)
      return Response.json({ valido: false, motivo: 'expirado' })
    }

    return Response.json({
      valido: true,
      escritorio: await nomeDoEscritorio(invite.office_id),
      role_id: invite.role_id || null,
      expires_at: invite.expires_at || null,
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
