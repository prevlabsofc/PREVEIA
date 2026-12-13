/**
 * Cron diário consolidado (Hobby: único agendamento Vercel).
 * Roda todas as tarefas em sequência com try/catch isolado.
 *
 * Auth: Authorization: Bearer CRON_SECRET (ou x-cron-secret).
 * ?dry=1 — só super admin: simula sem efeitos.
 * ?tarefa=xxx — roda só uma tarefa (manual / admin via API).
 *
 * Agendamento: vercel.json → 0 9 * * * (06:00 BRT).
 */

import {
  createAdminClient,
  tryCreateAdminClient,
} from '@/lib/supabase/admin'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import {
  executarCronDiario,
  executarTarefaCron,
  isCronTarefaId,
  respostaCronNaoAutorizado,
} from '@/lib/cron'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function GET(req: Request) {
  const url = new URL(req.url)
  const dry =
    url.searchParams.get('dry') === '1' ||
    url.searchParams.get('dry') === 'true'
  const tarefaParam = url.searchParams.get('tarefa')?.trim() || ''

  if (dry) {
    const gate = await requireSuperAdminRequest(req)
    if (!gate.ok) return gate.response
  } else {
    const denied = respostaCronNaoAutorizado(req)
    if (denied) return denied
  }

  if (!tryCreateAdminClient()) {
    return Response.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY ausente' },
      { status: 503 },
    )
  }

  const admin = createAdminClient()

  try {
    if (tarefaParam) {
      if (!isCronTarefaId(tarefaParam)) {
        return Response.json(
          { error: `tarefa_invalida:${tarefaParam}` },
          { status: 400 },
        )
      }
      const r = await executarTarefaCron(admin, tarefaParam, {
        dry,
        force: true,
        origem: 'manual',
      })
      return Response.json({
        ok: r.status !== 'erro',
        dry,
        at: new Date().toISOString(),
        ...r,
      })
    }

    const result = await executarCronDiario(admin, {
      dry,
      force: false,
      origem: 'cron',
    })

    return Response.json({
      ...result,
      at: new Date().toISOString(),
    })
  } catch (e) {
    console.error('[cron/diario]', e)
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro no cron diário' },
      { status: 500 },
    )
  }
}
