import { createAdminClient, normalizeAdminSupabaseError } from '@/lib/supabase/admin'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import { asDbPatch } from '@/lib/supabase/as-db-patch'
import type { FeedbackProblemaStatus } from '@/components/feedback/tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const STATUS_OK = new Set<FeedbackProblemaStatus>([
  'aberto',
  'em_andamento',
  'resolvido',
])

/**
 * PATCH — admin marca como resolvido / responde.
 */
export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  const { id } = await ctx.params
  if (!id) return Response.json({ error: 'id inválido' }, { status: 400 })

  const body = (await req.json().catch(() => ({}))) as {
    status?: string
    admin_resposta?: string
  }

  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  }

  if (typeof body.status === 'string' && STATUS_OK.has(body.status as FeedbackProblemaStatus)) {
    patch.status = body.status
    if (body.status === 'resolvido') {
      patch.resolvido_em = new Date().toISOString()
      patch.resolvido_por = gate.user.id
    }
  }

  if (typeof body.admin_resposta === 'string') {
    patch.admin_resposta = body.admin_resposta.trim().slice(0, 8000)
  }

  if (Object.keys(patch).length <= 1) {
    return Response.json({ error: 'nada para atualizar' }, { status: 400 })
  }

  try {
    const admin = createAdminClient()
    const { data, error } = await admin
      .from('feedback_problemas')
      .update(asDbPatch<'feedback_problemas'>(patch))
      .eq('id', id)
      .select('*')
      .maybeSingle()

    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ ok: true, problema: data })
  } catch (e) {
    const err = normalizeAdminSupabaseError(e)
    return Response.json({ error: err.message }, { status: 503 })
  }
}
