/**
 * Cron diário — retenção LGPD: avisa 7 dias antes e apaga anexos/resumos
 * após caso encerrado + N meses (padrão 12).
 */

import {
  createAdminClient,
  normalizeAdminSupabaseError,
  tryCreateAdminClient,
} from '@/lib/supabase/admin'
import { processarRetencaoAnexos } from '@/lib/lgpd/retencao'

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
    return Response.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY ausente' },
      { status: 503 },
    )
  }

  const dry =
    new URL(req.url).searchParams.get('dry') === '1' ||
    new URL(req.url).searchParams.get('dry') === 'true'

  try {
    const admin = createAdminClient()
    const result = await processarRetencaoAnexos(admin, { dry })
    return Response.json({ ok: true, dry, ...result })
  } catch (e: unknown) {
    const err = normalizeAdminSupabaseError(e)
    console.error('[cron/retencao-lgpd]', err.message)
    return Response.json({ error: err.message }, { status: 500 })
  }
}
