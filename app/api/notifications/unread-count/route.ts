import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { corte30DiasIso } from '@/lib/notifications'
import {
  escapePostgrestOrEq,
  montarOr,
} from '@/lib/seguranca/postgrest-escape'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const uid = sessao.user.id
  const corte = corte30DiasIso()

  const { count, error } = await sessao.supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .or(
      montarOr(
        escapePostgrestOrEq('user_id', uid),
        escapePostgrestOrEq('lawyer_id', uid),
      ),
    )
    .eq('read', false)
    .is('ocultada_em', null)
    .gte('created_at', corte)

  if (error) {
    const fb = await sessao.supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('lawyer_id', uid)
      .eq('read', false)
      .gte('created_at', corte)
    return Response.json({ count: fb.count ?? 0 })
  }

  return Response.json({ count: count ?? 0 })
}
