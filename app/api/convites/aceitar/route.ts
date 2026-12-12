
import { supabaseAdmin } from '@/lib/supabase/admin'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { aceitarConviteEscritorio } from '@/lib/office-invites-accept'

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
    const confirmarMulti = Boolean(body.confirmarMulti)

    const result = await aceitarConviteEscritorio(supabaseAdmin, {
      userId: sessao.user.id,
      userEmail: sessao.user.email,
      code,
      confirmarMulti,
    })

    if (!result.ok) {
      const status =
        result.codigo === 'precisa_confirmar_multi'
          ? 409
          : result.codigo === 'email_mismatch'
            ? 403
            : 400
      return Response.json(result, { status })
    }

    const { trackServerEvent } = await import('@/lib/analytics/server')
    trackServerEvent(sessao.user.id, 'convite_aceito', { via: 'api' })

    return Response.json(result)
  } catch (e) {
    console.error('[convites/aceitar]', e)
    const { captureException } = await import('@/lib/monitoring/sentry')
    captureException(e, { tags: { rota: 'convites_aceitar' } })
    return Response.json(
      { ok: false, erro: 'Falha ao aceitar convite', codigo: 'falha' },
      { status: 500 },
    )
  }
}
