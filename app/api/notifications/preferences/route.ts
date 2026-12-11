import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import {
  DEFAULT_NOTIF_PREFS,
  carregarPreferencias,
  salvarPreferencias,
  type NotificationPreferences,
} from '@/lib/notifications'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const prefs = await carregarPreferencias(sessao.supabase, sessao.user.id)
  return Response.json({ preferences: prefs })
}

export async function PUT(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  let body: Partial<NotificationPreferences> = {}
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: 'invalid_body' }, { status: 400 })
  }

  const prefs: NotificationPreferences = {
    mensagens: body.mensagens !== false,
    tarefas: body.tarefas !== false,
    sistema: body.sistema !== false,
  }

  const res = await salvarPreferencias(sessao.supabase, sessao.user.id, prefs)
  if (!res.ok) {
    // Tabela ainda não existe: devolve defaults sem falhar a UI
    return Response.json({
      preferences: DEFAULT_NOTIF_PREFS,
      warning: res.error,
    })
  }
  return Response.json({ preferences: prefs })
}
