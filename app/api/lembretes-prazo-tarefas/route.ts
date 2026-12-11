import { createClient } from '@supabase/supabase-js'
import { criarNotificacoes } from '@/lib/notifications'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Notifica prazo de amanhã e tarefas já atrasadas. */
const COOLDOWN_DIAS = 1

function autorizarCron(req: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const auth = req.headers.get('authorization') || ''
  const bearer = auth.replace(/^Bearer\s+/i, '').trim()
  const header = req.headers.get('x-cron-secret') || ''
  return bearer === secret || header === secret
}

function adminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )
}

/**
 * Cria notificações para tarefas com prazo amanhã ou já vencidas (abertas).
 * Inclui assignees + watchers. Evita spam com cooldown por link+tipo.
 */
export async function GET(req: Request) {
  if (!autorizarCron(req)) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const db = adminClient()
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  const amanha = new Date(hoje)
  amanha.setDate(amanha.getDate() + 1)
  const hojeStr = hoje.toISOString().slice(0, 10)
  const amanhaStr = amanha.toISOString().slice(0, 10)

  const { data: tasks, error } = await db
    .from('tasks')
    .select('id, titulo, responsavel_id, prazo, status, office_id, criado_por')
    .neq('status', 'concluida')
    .not('prazo', 'is', null)
    .lte('prazo', amanhaStr)

  if (error) {
    console.error('[lembretes-prazo-tarefas]', error.message)
    return Response.json({ error: error.message }, { status: 500 })
  }

  let criados = 0
  let pulados = 0
  const cooldownDesde = new Date()
  cooldownDesde.setDate(cooldownDesde.getDate() - COOLDOWN_DIAS)

  const taskIds = (tasks || []).map((t) => t.id as string)
  const assignees = new Map<string, string[]>()
  const watchers = new Map<string, string[]>()
  if (taskIds.length) {
    const [{ data: aRows }, { data: wRows }] = await Promise.all([
      db.from('task_assignees').select('task_id, lawyer_id').in('task_id', taskIds),
      db.from('task_watchers').select('task_id, lawyer_id').in('task_id', taskIds),
    ])
    for (const r of aRows || []) {
      const tid = String((r as { task_id: string }).task_id)
      const list = assignees.get(tid) || []
      list.push(String((r as { lawyer_id: string }).lawyer_id))
      assignees.set(tid, list)
    }
    for (const r of wRows || []) {
      const tid = String((r as { task_id: string }).task_id)
      const list = watchers.get(tid) || []
      list.push(String((r as { lawyer_id: string }).lawyer_id))
      watchers.set(tid, list)
    }
  }

  for (const t of tasks || []) {
    const link = `/tarefas?task=${t.id}`
    const prazo = String(t.prazo).slice(0, 10)
    const atrasada = prazo < hojeStr
    const amanhaOk = prazo === amanhaStr
    if (!atrasada && !amanhaOk) {
      // prazo hoje ou outro — só amanhã e atrasadas conforme produto
      if (prazo !== hojeStr) continue
    }

    const tipo = atrasada ? 'task_overdue' : 'task_due'
    const titulo = atrasada
      ? `Tarefa atrasada: ${t.titulo}`
      : prazo === amanhaStr
        ? `Prazo amanhã: ${t.titulo}`
        : `Prazo hoje: ${t.titulo}`

    const destinatarios = [
      ...new Set([
        String(t.responsavel_id || ''),
        ...(assignees.get(String(t.id)) || []),
        ...(watchers.get(String(t.id)) || []),
      ]),
    ].filter(Boolean)

    for (const lawyerId of destinatarios) {
      const { data: recentes } = await db
        .from('notifications')
        .select('id')
        .eq('lawyer_id', lawyerId)
        .in('type', [tipo, 'prazo_tarefa'])
        .eq('link', link)
        .gte('created_at', cooldownDesde.toISOString())
        .limit(1)

      if (recentes && recentes.length > 0) {
        pulados++
        continue
      }

      const n = await criarNotificacoes(db, {
        userIds: [lawyerId],
        titulo,
        tipo,
        categoria: 'tarefas',
        corpo: atrasada ? 'O prazo desta tarefa já passou' : 'O prazo desta tarefa está chegando',
        link,
        refId: String(t.id),
        officeId: t.office_id || null,
        status: 'done',
        progress: 100,
        preferRpc: true,
      })
      if (n > 0) criados++
    }
  }

  return Response.json({
    ok: true,
    verificados: (tasks || []).length,
    criados,
    pulados,
  })
}

export async function POST(req: Request) {
  return GET(req)
}
