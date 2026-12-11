import { createClient } from '@supabase/supabase-js'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Lista usuários da plataforma (painel admin).
 * Somente `lawyers.is_super_admin = true`. Conta normal → 403.
 */
export async function GET(req: Request) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  )

  const { data, error } = await admin
    .from('lawyers')
    .select(
      'id, name, email, oab_number, oab_uf, plan, role, is_super_admin, docs_trial_used, created_at, status, office_role, cargo',
    )
    .order('created_at', { ascending: false })

  if (error) {
    return Response.json({ error: error.message }, { status: 500 })
  }

  return Response.json({ ok: true, lawyers: data || [] })
}
