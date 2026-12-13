import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import {
  NOTIF_PAGE_SIZE,
  corte30DiasIso,
  type NotifAba,
} from '@/lib/notifications'
import {
  escapePostgrestOrEq,
  montarOr,
} from '@/lib/seguranca/postgrest-escape'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function parseAba(raw: string | null): NotifAba {
  if (raw === 'mensagens' || raw === 'tarefas' || raw === 'sistema') return raw
  return 'todas'
}

/** Lista notificações paginadas (últimos 30 dias, sem ocultadas). */
export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const url = new URL(req.url)
  const aba = parseAba(url.searchParams.get('aba'))
  const cursor = url.searchParams.get('cursor')
  const limit = Math.min(
    Math.max(Number(url.searchParams.get('limit') || NOTIF_PAGE_SIZE) || NOTIF_PAGE_SIZE, 1),
    50
  )
  const corte = corte30DiasIso()
  const uid = sessao.user.id

  let q = sessao.supabase
    .from('notifications')
    .select('*')
    .or(
      montarOr(
        escapePostgrestOrEq('user_id', uid),
        escapePostgrestOrEq('lawyer_id', uid),
      ),
    )
    .is('ocultada_em', null)
    .gte('created_at', corte)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (aba !== 'todas') {
    q = q.eq('categoria', aba)
  }
  if (cursor) {
    q = q.lt('created_at', cursor)
  }

  const { data, error } = await q
  if (error) {
    // Fallback sem coluna ocultada_em / categoria
    let fb = sessao.supabase
      .from('notifications')
      .select('*')
      .eq('lawyer_id', uid)
      .gte('created_at', corte)
      .order('created_at', { ascending: false })
      .limit(limit)
    if (cursor) fb = fb.lt('created_at', cursor)
    const res = await fb
    if (res.error) {
      return Response.json({ error: res.error.message }, { status: 500 })
    }
    const items = (res.data || []).filter((n) => {
      if (aba === 'todas') return true
      const t = String(n.type || '')
      if (aba === 'mensagens') return t === 'chat_message' || t === 'chat'
      if (aba === 'tarefas') {
        return (
          t === 'info' ||
          t === 'prazo_tarefa' ||
          t.startsWith('task_') ||
          t === 'task'
        )
      }
      return t !== 'chat_message' && t !== 'chat' && t !== 'info' && t !== 'prazo_tarefa' && !t.startsWith('task_')
    })
    return Response.json({
      items,
      nextCursor: items.length === limit ? items[items.length - 1]?.created_at ?? null : null,
    })
  }

  const items = data || []
  return Response.json({
    items,
    nextCursor: items.length === limit ? items[items.length - 1]?.created_at ?? null : null,
  })
}

/** Limpar todas (soft: ocultada_em) ou hard delete se RPC ausente. */
export async function DELETE(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { data, error } = await sessao.supabase.rpc('notifications_clear_all')
  if (!error) {
    return Response.json({ ok: true, cleared: data ?? 0 })
  }

  const uid = sessao.user.id
  const { error: delErr } = await sessao.supabase
    .from('notifications')
    .delete()
    .or(
      montarOr(
        escapePostgrestOrEq('user_id', uid),
        escapePostgrestOrEq('lawyer_id', uid),
      ),
    )

  if (delErr) {
    await sessao.supabase.from('notifications').delete().eq('lawyer_id', uid)
  }
  return Response.json({ ok: true })
}
