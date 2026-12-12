import { asDbPatch } from '@/lib/supabase/as-db-patch'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import { docsLimitDoPlano, normalizarPlano } from '@/lib/planos/limites'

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
  let planoNormalizado: string | null = null
  if (typeof body.plan === 'string' && body.plan.trim()) {
    const plan = normalizarPlano(body.plan.trim())
    planoNormalizado = plan
    patch.plan = plan
    patch.docs_limit = DOCS_LIMITS[plan] ?? docsLimitDoPlano(plan)
  }

  if (Object.keys(patch).length === 0) {
    return Response.json({ error: 'nada para atualizar' }, { status: 400 })
  }

  const admin = supabaseAdmin

  const { data, error } = await admin
    .from('lawyers')
    .update(asDbPatch<'lawyers'>(patch as Record<string, unknown>) as never)
    .eq('id', id)
    .select('id, status, plan, docs_limit, office_id')
    .maybeSingle()

  if (error) {
    return Response.json({ error: error.message }, { status: 500 })
  }

  // Mantém assinatura ativa alinhada ao plano do dono (fonte de obterPlanoEfetivo).
  if (planoNormalizado && data) {
    await admin.from('assinaturas').upsert(
      {
        lawyer_id: id,
        office_id: data.office_id || null,
        plano: planoNormalizado,
        status: 'ativa',
        updated_at: new Date().toISOString(),
      } as never,
      { onConflict: 'lawyer_id' },
    )
  }

  return Response.json({ ok: true, lawyer: data })
}
