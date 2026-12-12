/**
 * Cron mensal — varre modelos Marple + escritório vs base jurídica vigente
 * e enfileira sugestões (nunca altera modelos sozinho).
 *
 * Agendado em vercel.json: /api/cron/varredura-modelos
 */

import {
  createAdminClient,
  tryCreateAdminClient,
} from '@/lib/supabase/admin'
import { executarVarreduraModelos } from '@/lib/modelos-correcao/varredura'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

function autorizarCron(req: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const auth = req.headers.get('authorization') || ''
  const bearer = auth.replace(/^Bearer\s+/i, '').trim()
  const header = req.headers.get('x-cron-secret') || ''
  return bearer === secret || header === secret
}

export async function GET(req: Request) {
  if (!process.env.CRON_SECRET) {
    return Response.json(
      { error: 'CRON_SECRET não configurado no ambiente' },
      { status: 503 },
    )
  }
  if (!autorizarCron(req)) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (!tryCreateAdminClient()) {
    return Response.json({ error: 'SUPABASE_SERVICE_ROLE_KEY ausente' }, { status: 503 })
  }

  const admin = createAdminClient()
  const limite = Math.min(
    200,
    Math.max(1, Number(new URL(req.url).searchParams.get('limit') || 80)),
  )

  try {
    const resultado = await executarVarreduraModelos(admin, { limitePorTipo: limite })
    return Response.json({
      ...resultado,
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
