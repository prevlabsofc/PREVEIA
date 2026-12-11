import { createClient } from '@supabase/supabase-js'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Atualiza ticket de suporte (resposta/status) — só super admin.
 */
export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  const { id } = await ctx.params
  if (!id) return Response.json({ error: 'id inválido' }, { status: 400 })

  const body = await req.json().catch(() => ({}))
  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  }
  if (typeof body.admin_reply === 'string') patch.admin_reply = body.admin_reply
  if (typeof body.status === 'string' && body.status.trim()) patch.status = body.status.trim()

  if (Object.keys(patch).length <= 1) {
    return Response.json({ error: 'nada para atualizar' }, { status: 400 })
  }

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  )

  const { data, error } = await admin
    .from('support_tickets')
    .update(patch)
    .eq('id', id)
    .select('*')
    .maybeSingle()

  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ ok: true, ticket: data })
}
