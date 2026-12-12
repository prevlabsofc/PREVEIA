/**
 * Cron diário — apaga definitivo arquivos na lixeira há mais de 30 dias
 * (Storage + banco).
 */

import {
  createAdminClient,
  normalizeAdminSupabaseError,
  tryCreateAdminClient,
} from '@/lib/supabase/admin'
import { asRows } from '@/lib/supabase/as-db-patch'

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

type Expirado = {
  id: string
  bucket: string
  path: string
  size_bytes: number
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
    500,
    Math.max(1, Number(new URL(req.url).searchParams.get('limit') || 200)),
  )

  try {
    const { data, error } = await admin.rpc('armazenamento_lixeira_expirada', {
      p_limite: limite,
    })

    if (error) {
      // Migration ainda não aplicada
      return Response.json({
        ok: true,
        migrationPendente: true,
        apagados: 0,
        aviso: error.message,
      })
    }

    const itens = asRows<Expirado[]>(data || [])
    let apagados = 0
    const falhas: string[] = []

    for (const item of itens) {
      try {
        if (item.bucket && item.path) {
          await admin.storage.from(item.bucket).remove([item.path])
        }
        const { error: delErr } = await admin
          .from('armazenamento_arquivos')
          .delete()
          .eq('id', item.id)
        if (delErr) {
          falhas.push(`${item.id}: ${delErr.message}`)
        } else {
          apagados += 1
        }
      } catch (e) {
        falhas.push(
          `${item.id}: ${e instanceof Error ? e.message : 'erro'}`,
        )
      }
    }

    return Response.json({
      ok: true,
      candidatos: itens.length,
      apagados,
      falhas: falhas.length ? falhas : undefined,
    })
  } catch (e: unknown) {
    const err = normalizeAdminSupabaseError(e)
    console.error('[cron/armazenamento-lixeira]', err.message)
    return Response.json({ error: err.message }, { status: 500 })
  }
}
