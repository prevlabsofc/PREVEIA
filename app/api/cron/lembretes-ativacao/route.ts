import {
  createAdminClient,
  normalizeAdminSupabaseError,
  tryCreateAdminClient,
} from '@/lib/supabase/admin'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import { processarLembretesAtivacao } from '@/lib/lembretes-ativacao/processar'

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

function adminClient() {
  return createAdminClient()
}

/**
 * Cron diário (10h Brasília = 13:00 UTC) — lembretes de ativação.
 * ?dry=1 — só super admin: lista quem receberia, sem enviar.
 */
export async function GET(req: Request) {
  const url = new URL(req.url)
  const dry = url.searchParams.get('dry') === '1' || url.searchParams.get('dry') === 'true'

  if (dry) {
    const gate = await requireSuperAdminRequest(req)
    if (!gate.ok) return gate.response
  } else {
    if (!process.env.CRON_SECRET) {
      return Response.json(
        { error: 'CRON_SECRET não configurado no ambiente' },
        { status: 503 }
      )
    }
    if (!autorizarCron(req)) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }
  }

  if (!tryCreateAdminClient()) {
    return Response.json({ error: 'SUPABASE_SERVICE_ROLE_KEY ausente' }, { status: 503 })
  }

  try {
    const result = await processarLembretesAtivacao(adminClient(), { dry })
    return Response.json({ ok: true, ...result })
  } catch (e: unknown) {
    const err = normalizeAdminSupabaseError(e)
    console.error('[cron/lembretes-ativacao]', err.message)
    return Response.json({ error: err.message }, { status: 500 })
  }
}
