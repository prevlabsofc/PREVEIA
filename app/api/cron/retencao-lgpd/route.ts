/**
 * Cron — retenção LGPD + retenção pós-cancelamento (Prompt V).
 * Mantido para disparo manual; agendamento consolidado em /api/cron/diario.
 */

import {
  createAdminClient,
  normalizeAdminSupabaseError,
  tryCreateAdminClient,
} from '@/lib/supabase/admin'
import { executarTarefaCron, respostaCronNaoAutorizado } from '@/lib/cron'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function GET(req: Request) {
  const denied = respostaCronNaoAutorizado(req)
  if (denied) return denied
  if (!tryCreateAdminClient()) {
    return Response.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY ausente' },
      { status: 503 },
    )
  }

  const dry =
    new URL(req.url).searchParams.get('dry') === '1' ||
    new URL(req.url).searchParams.get('dry') === 'true'

  try {
    const r = await executarTarefaCron(createAdminClient(), 'retencao-lgpd', {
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
    console.error('[cron/retencao-lgpd]', err.message)
    return Response.json({ error: err.message }, { status: 500 })
  }
}
