/**
 * Cron diário — cobrança/renovação Pix (InfinitePay).
 * Agendar em vercel.json: "0 12 * * *" → /api/cron/cobranca-pix
 * Auth: Authorization: Bearer CRON_SECRET ou x-cron-secret.
 * ?dry=1 — só super admin: simula sem enviar.
 */

import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { processarCronCobrancaPix } from '@/lib/pagamentos'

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
  const url = new URL(req.url)
  const dry =
    url.searchParams.get('dry') === '1' ||
    url.searchParams.get('dry') === 'true'

  if (dry) {
    const gate = await requireSuperAdminRequest(req)
    if (!gate.ok) return gate.response
  } else {
    if (!process.env.CRON_SECRET) {
      return Response.json(
        { error: 'CRON_SECRET não configurado no ambiente' },
        { status: 503 },
      )
    }
    if (!autorizarCron(req)) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }
  }

  if (!tryCreateAdminClient()) {
    return Response.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY ausente' },
      { status: 503 },
    )
  }

  try {
    const result = await processarCronCobrancaPix({ dry })
    return Response.json({ ok: true, ...result })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'erro_cron_pix'
    console.error('[cron/cobranca-pix]', msg)
    return Response.json({ error: msg }, { status: 500 })
  }
}
