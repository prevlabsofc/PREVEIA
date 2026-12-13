/**
 * Cron — alerta de custo de IA.
 * Mantido para disparo manual; agendamento consolidado em /api/cron/diario.
 * ?dry=1 — só super admin: simula sem inserir/enviar.
 */

import {
  createAdminClient,
  normalizeAdminSupabaseError,
  tryCreateAdminClient,
} from '@/lib/supabase/admin'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import { executarTarefaCron, respostaCronNaoAutorizado } from '@/lib/cron'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

export async function GET(req: Request) {
  const url = new URL(req.url)
  const dry = url.searchParams.get('dry') === '1' || url.searchParams.get('dry') === 'true'

  if (dry) {
    const gate = await requireSuperAdminRequest(req)
    if (!gate.ok) return gate.response
  } else {
    const denied = respostaCronNaoAutorizado(req)
    if (denied) return denied
  }

  if (!tryCreateAdminClient()) {
    return Response.json({ error: 'SUPABASE_SERVICE_ROLE_KEY ausente' }, { status: 503 })
  }

  try {
    const r = await executarTarefaCron(createAdminClient(), 'alerta-custo-ia', {
      dry,
      force: true,
      origem: 'manual',
    })
    return Response.json({
      ok: r.status !== 'erro',
      ...((r.resultado && typeof r.resultado === 'object') ? r.resultado : {}),
      status: r.status,
      duracao_ms: r.duracao_ms,
      erro: r.erro,
    })
  } catch (e: unknown) {
    const err = normalizeAdminSupabaseError(e)
    console.error('[cron/alerta-custo-ia]', err.message)
    return Response.json({ error: err.message }, { status: 500 })
  }
}
