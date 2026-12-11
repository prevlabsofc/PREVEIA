import { createClient } from '@supabase/supabase-js'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Dias de antecedência para avisar prazo próximo. */
const DIAS_AVISO = 2
const TIPO = 'prazo_tarefa'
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
 * Cria notificações para tarefas com prazo nos próximos DIAS_AVISO dias
 * (ou já vencidas e ainda abertas). Evita spam com cooldown por link.
 */
export async function GET(req: Request) {
  if (!autorizarCron(req)) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const db = adminClient()
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  const limite = new Date(hoje)
  limite.setDate(limite.getDate() + DIAS_AVISO)
  const hojeStr = hoje.toISOString().slice(0, 10)
  const limiteStr = limite.toISOString().slice(0, 10)

  const { data: tasks, error } = await db
    .from('tasks')
    .select('id, titulo, responsavel_id, prazo, status')
    .neq('status', 'concluida')
    .not('prazo', 'is', null)
    .lte('prazo', limiteStr)

  if (error) {
    console.error('[lembretes-prazo-tarefas]', error.message)
    return Response.json({ error: error.message }, { status: 500 })
  }

  let criados = 0
  let pulados = 0
  const cooldownDesde = new Date()
  cooldownDesde.setDate(cooldownDesde.getDate() - COOLDOWN_DIAS)

  for (const t of tasks || []) {
    const link = `/tarefas?task=${t.id}`
    const { data: recentes } = await db
      .from('notifications')
      .select('id')
      .eq('lawyer_id', t.responsavel_id)
      .eq('type', TIPO)
      .eq('link', link)
      .gte('created_at', cooldownDesde.toISOString())
      .limit(1)

    if (recentes && recentes.length > 0) {
      pulados++
      continue
    }

    const prazo = String(t.prazo).slice(0, 10)
    const atrasada = prazo < hojeStr
    const titulo = atrasada
      ? `Prazo vencido: ${t.titulo}`
      : `Prazo próximo: ${t.titulo}`

    const { error: nErr } = await db.from('notifications').insert({
      lawyer_id: t.responsavel_id,
      title: titulo,
      type: TIPO,
      link,
      status: 'done',
      progress: 100,
      read: false,
    })
    if (nErr) {
      await db.from('notifications').insert({
        lawyer_id: t.responsavel_id,
        title: titulo,
        type: 'warning',
        link,
        status: 'done',
        progress: 100,
      })
    }
    criados++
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
