
import { supabaseAdmin } from '@/lib/supabase/admin'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { recusarConviteEscritorio } from '@/lib/office-invites-accept'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  try {
    const sessao = await sessaoDaRequisicao(req)
    if (!sessao) {
      return Response.json({ ok: false, erro: 'Não autenticado', codigo: 'nao_autenticado' }, { status: 401 })
    }

    let body: Record<string, unknown>
    try {
      body = (await req.json()) as Record<string, unknown>
    } catch {
      return Response.json({ ok: false, erro: 'Corpo inválido', codigo: 'invalido' }, { status: 400 })
    }

    const code = String(body.code || body.codigo || '').trim()
    const result = await recusarConviteEscritorio(supabaseAdmin, {
      userId: sessao.user.id,
      userEmail: sessao.user.email,
      code,
    })

    if (!result.ok) {
      return Response.json(result, { status: 400 })
    }
    return Response.json(result)
  } catch (e) {
    console.error('[convites/recusar]', e)
    return Response.json(
      { ok: false, erro: 'Falha ao recusar convite', codigo: 'falha' },
      { status: 500 },
    )
  }
}
