/**
 * Cron mensal — varredura de modelos vs base jurídica.
 * Mantido para disparo manual; no diário só roda no dia 1 (BRT).
 */

import {
  createAdminClient,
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
    return Response.json({ error: 'SUPABASE_SERVICE_ROLE_KEY ausente' }, { status: 503 })
  }

  try {
    const r = await executarTarefaCron(createAdminClient(), 'varredura-modelos', {
      force: true,
      origem: 'manual',
    })
    return Response.json({
      ok: r.status !== 'erro',
      ...((r.resultado && typeof r.resultado === 'object') ? r.resultado : {}),
      status: r.status,
      duracao_ms: r.duracao_ms,
      erro: r.erro,
      executadoEm: new Date().toISOString(),
    })
  } catch (e: unknown) {
    console.error('[cron/varredura-modelos]', e)
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro na varredura' },
      { status: 500 },
    )
  }
}
