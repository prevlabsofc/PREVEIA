/**
 * GET /api/health/supabase — testa a chave admin com um select simples.
 * Somente super admin.
 */

import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import {
  createAdminClient,
  normalizeAdminSupabaseError,
  supabaseProjectHost,
} from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  try {
    const admin = createAdminClient()
    const { error } = await admin.from('lawyers').select('id').limit(1)

    if (error) {
      const normalized = normalizeAdminSupabaseError(error)
      return Response.json(
        {
          ok: false,
          projeto: supabaseProjectHost(),
          error: normalized.message,
          codigo:
            'codigo' in normalized
              ? (normalized as { codigo?: string }).codigo
              : undefined,
        },
        { status: 503 },
      )
    }

    return Response.json({
      ok: true,
      projeto: supabaseProjectHost(),
    })
  } catch (e: unknown) {
    const err = normalizeAdminSupabaseError(e)
    return Response.json(
      {
        ok: false,
        projeto: supabaseProjectHost(),
        error: err.message,
        codigo:
          'codigo' in err ? (err as { codigo?: string }).codigo : undefined,
      },
      { status: 503 },
    )
  }
}
