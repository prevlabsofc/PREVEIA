import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import type { NotifCategoria } from '@/lib/notifications'
import {
  escapePostgrestOrEq,
  montarOr,
} from '@/lib/seguranca/postgrest-escape'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  let categoria: NotifCategoria | null = null
  try {
    const body = await req.json()
    if (body?.categoria === 'mensagens' || body?.categoria === 'tarefas' || body?.categoria === 'sistema') {
      categoria = body.categoria
    }
  } catch {
    /* body vazio ok */
  }

  const { data, error } = await sessao.supabase.rpc('notifications_mark_all_read', {
    p_categoria: categoria,
  })

  if (!error) {
    return Response.json({ ok: true, marked: data ?? 0 })
  }

  const uid = sessao.user.id
  let q = sessao.supabase
    .from('notifications')
    .update({ read: true, lida_em: new Date().toISOString(), unread_count: 0 })
    .or(
      montarOr(
        escapePostgrestOrEq('user_id', uid),
        escapePostgrestOrEq('lawyer_id', uid),
      ),
    )
    .eq('read', false)

  if (categoria) q = q.eq('categoria', categoria)

  const res = await q
  if (res.error) {
    await sessao.supabase
      .from('notifications')
      .update({ read: true })
      .eq('lawyer_id', uid)
      .eq('read', false)
  }

  return Response.json({ ok: true })
}
