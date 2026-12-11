import { createClient } from '@supabase/supabase-js'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import { docsLimitDoPlano } from '@/lib/planos/limites'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const DOCS_LIMITS: Record<string, number> = {
  trial: docsLimitDoPlano('trial'),
  starter: docsLimitDoPlano('starter'),
  plus: docsLimitDoPlano('plus'),
  premium: docsLimitDoPlano('premium'),
  enterprise: docsLimitDoPlano('enterprise'),
}

/**
 * Atualiza status/plano de um advogado (painel admin).
 * Somente `lawyers.is_super_admin = true`.
 */
export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  const { id } = await ctx.params
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    return Response.json({ error: 'id inválido' }, { status: 400 })
  }

  const body = await req.json().catch(() => ({}))
  const patch: Record<string, unknown> = {}

  if (body.status === 'active' || body.status === 'suspended') {
    patch.status = body.status
  }
  if (typeof body.plan === 'string' && body.plan.trim()) {
    const plan = body.plan.trim()
    patch.plan = plan
    patch.docs_limit = DOCS_LIMITS[plan] ?? 100
  }

  if (Object.keys(patch).length === 0) {
    return Response.json({ error: 'nada para atualizar' }, { status: 400 })
  }

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  )

  const { data, error } = await admin
    .from('lawyers')
    .update(patch)
    .eq('id', id)
    .select('id, status, plan, docs_limit')
    .maybeSingle()

  if (error) {
    return Response.json({ error: error.message }, { status: 500 })
  }

  return Response.json({ ok: true, lawyer: data })
}
