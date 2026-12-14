import { supabaseAdmin } from '@/lib/supabase/admin'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type LawyerAdminRow = Record<string, unknown>

/**
 * Lista usuários da plataforma (painel admin).
 * Somente `lawyers.is_super_admin = true`. Conta normal → 403.
 */
export async function GET(req: Request) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  const admin = supabaseAdmin

  const COLS_COM_CARGO =
    'id, name, email, oab_number, oab_uf, plan, role, papel_plataforma, is_super_admin, docs_trial_used, created_at, status, office_role, cargo'
  const COLS_SEM_CARGO =
    'id, name, email, oab_number, oab_uf, plan, role, papel_plataforma, is_super_admin, docs_trial_used, created_at, status, office_role'

  // cargo ainda não está em database.types — select tipado via unknown.
  const first = await admin
    .from('lawyers')
    .select(COLS_COM_CARGO)
    .order('created_at', { ascending: false })

  let lawyers: LawyerAdminRow[] = []
  let errorMsg: string | null = null

  if (first.error && /cargo|does not exist|42703/i.test(first.error.message || '')) {
    // Produção pode ainda não ter lawyers.cargo — não derruba Admin > Advogados.
    console.warn('[admin/usuarios] lawyers.cargo ausente — retry sem coluna')
    const retry = await admin
      .from('lawyers')
      .select(COLS_SEM_CARGO)
      .order('created_at', { ascending: false })
    if (retry.error) {
      errorMsg = retry.error.message
    } else {
      lawyers = (retry.data || []) as unknown as LawyerAdminRow[]
    }
  } else if (first.error) {
    errorMsg = first.error.message
  } else {
    lawyers = (first.data || []) as unknown as LawyerAdminRow[]
  }

  if (errorMsg) {
    return Response.json({ error: errorMsg }, { status: 500 })
  }

  return Response.json({ ok: true, lawyers })
}
