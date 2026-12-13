/**
 * Admin — listar execuções e disparar tarefas do cron (só super admin).
 * GET  → últimas execuções
 * POST → { tarefa?: CronTarefaId } | { todas: true }
 */

import {
  createAdminClient,
  normalizeAdminSupabaseError,
  tryCreateAdminClient,
} from '@/lib/supabase/admin'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import {
  CRON_TAREFA_LABELS,
  CRON_TAREFAS,
  executarCronDiario,
  executarTarefaCron,
  isCronTarefaId,
  listarUltimasExecucoes,
} from '@/lib/cron'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function GET(req: Request) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  if (!tryCreateAdminClient()) {
    return Response.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY ausente' },
      { status: 503 },
    )
  }

  const limite = Math.min(
    100,
    Math.max(1, Number(new URL(req.url).searchParams.get('limit') || 40)),
  )

  try {
    const admin = createAdminClient()
    const { rows, migrationPendente } = await listarUltimasExecucoes(admin, limite)
    return Response.json({
      ok: true,
      tarefas: CRON_TAREFAS.map((id) => ({
        id,
        label: CRON_TAREFA_LABELS[id],
      })),
      execucoes: rows,
      migrationPendente: migrationPendente || false,
    })
  } catch (e: unknown) {
    const err = normalizeAdminSupabaseError(e)
    return Response.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  if (!tryCreateAdminClient()) {
    return Response.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY ausente' },
      { status: 503 },
    )
  }

  let body: { tarefa?: string; todas?: boolean; dry?: boolean } = {}
  try {
    body = (await req.json()) as typeof body
  } catch {
    body = {}
  }

  const dry = Boolean(body.dry)
  const admin = createAdminClient()
  const opts = {
    dry,
    force: true,
    origem: 'admin' as const,
    acionadoPor: gate.user.id,
  }

  try {
    if (body.todas) {
      const result = await executarCronDiario(admin, opts)
      return Response.json(result)
    }

    const tarefa = String(body.tarefa || '').trim()
    if (!tarefa || !isCronTarefaId(tarefa)) {
      return Response.json(
        { error: 'Informe tarefa válida ou { todas: true }' },
        { status: 400 },
      )
    }

    const r = await executarTarefaCron(admin, tarefa, opts)
    return Response.json({
      ok: r.status !== 'erro',
      ...r,
    })
  } catch (e: unknown) {
    const err = normalizeAdminSupabaseError(e)
    console.error('[admin/cron]', err.message)
    return Response.json({ error: err.message }, { status: 500 })
  }
}
