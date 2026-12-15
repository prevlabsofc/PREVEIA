
import { supabaseAdmin } from '@/lib/supabase/admin'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { inviteIsExpired } from '@/lib/office-invites'
import { rotuloPapel } from '@/lib/papeis/rotulos'

export const runtime = 'nodejs'

/** Convites por e-mail pendentes para a conta logada. */
export async function GET(req: Request) {
  try {
    const sessao = await sessaoDaRequisicao(req)
    if (!sessao) {
      return Response.json({ ok: false, erro: 'Não autenticado' }, { status: 401 })
    }

    const email = (sessao.user.email || '').trim().toLowerCase()
    if (!email) {
      return Response.json({ ok: true, convites: [] })
    }

    const { data: rows } = await supabaseAdmin
      .from('office_invites')
      .select('code, email, role_id, invite_type, status, expires_at, created_at, used, office_id, created_by')
      .eq('invite_type', 'email')
      .eq('status', 'pendente')
      .eq('used', false)
      .ilike('email', email)
      .order('created_at', { ascending: false })
      .limit(50)

    const agora = Date.now()
    const validos = (rows || []).filter(
      (r) => !inviteIsExpired(r.status, r.expires_at, agora),
    )

    const officeIds = [...new Set(validos.map((r) => r.office_id).filter(Boolean))]
    const roleIds = [...new Set(validos.map((r) => r.role_id).filter(Boolean))] as string[]

    const officeNomes = new Map<string, string>()
    if (officeIds.length) {
      const { data: offices } = await supabaseAdmin
        .from('offices')
        .select('id, nome')
        .in('id', officeIds)
      for (const o of offices || []) {
        if (o.nome) officeNomes.set(o.id, o.nome.trim())
      }
    }

    const cargoNomes = new Map<string, string>()
    if (roleIds.length) {
      const { data: roles } = await supabaseAdmin
        .from('office_roles')
        .select('id, nome')
        .in('id', roleIds)
      for (const r of roles || []) {
        if (r.nome) cargoNomes.set(r.id, r.nome.trim())
      }
    }

    const convites = validos.map((r) => ({
      id: r.code,
      code: r.code,
      email: r.email,
      office_id: r.office_id,
      escritorio: officeNomes.get(r.office_id) || 'Escritório',
      cargo:
        rotuloPapel(
          (r.role_id && cargoNomes.get(r.role_id)) || 'Advogado',
        ) || 'Advogado',
      created_at: r.created_at,
      expires_at: r.expires_at,
    }))

    return Response.json({ ok: true, convites })
  } catch (e) {
    console.error('[convites/pendentes]', e)
    return Response.json({ ok: false, erro: 'Falha ao listar convites' }, { status: 500 })
  }
}
