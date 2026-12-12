import {
  createAdminClient,
  normalizeAdminSupabaseError,
} from '@/lib/supabase/admin'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import type { FeedbackNps, FeedbackProblema } from '@/components/feedback/tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET — lista problemas + NPS para o painel /admin.
 */
export async function GET(req: Request) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  try {
    const admin = createAdminClient()

    const [probRes, npsRes] = await Promise.all([
      admin
        .from('feedback_problemas')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200),
      admin
        .from('feedback_nps')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200),
    ])

    if (probRes.error) {
      return Response.json(
        { error: probRes.error.message, problemas: [], nps: [] },
        { status: 200 },
      )
    }
    if (npsRes.error) {
      return Response.json(
        { error: npsRes.error.message, problemas: [], nps: [] },
        { status: 200 },
      )
    }

    const problemas = (probRes.data || []) as FeedbackProblema[]
    const nps = (npsRes.data || []) as FeedbackNps[]

    const lawyerIds = [
      ...new Set([
        ...problemas.map((p) => p.lawyer_id),
        ...nps.map((n) => n.lawyer_id),
      ]),
    ].filter(Boolean)

    const { data: lawyers } = lawyerIds.length
      ? await admin.from('lawyers').select('id, name, email').in('id', lawyerIds)
      : { data: [] as Array<{ id: string; name: string | null; email: string | null }> }

    const map = new Map((lawyers || []).map((l) => [l.id, l]))

    const problemasEnriquecidos = problemas.map((p) => ({
      ...p,
      lawyer_name: map.get(p.lawyer_id)?.name || null,
      lawyer_email: map.get(p.lawyer_id)?.email || null,
    }))

    const npsEnriquecidos = nps.map((n) => ({
      ...n,
      lawyer_name: map.get(n.lawyer_id)?.name || null,
      lawyer_email: map.get(n.lawyer_id)?.email || null,
    }))

    return Response.json({
      ok: true,
      problemas: problemasEnriquecidos,
      nps: npsEnriquecidos,
    })
  } catch (e) {
    const err = normalizeAdminSupabaseError(e)
    return Response.json({ error: err.message, problemas: [], nps: [] }, { status: 503 })
  }
}
