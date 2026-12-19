import {
  createAdminClient,
  normalizeAdminSupabaseError,
} from '@/lib/supabase/admin'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import type {
  ErroClienteAdmin,
  FeedbackNps,
  FeedbackProblema,
} from '@/components/feedback/tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET — lista problemas + NPS + erros_cliente para o painel /admin.
 * Query opcional: ?codigo=MRP-SRV-XXXXXX
 */
export async function GET(req: Request) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  try {
    const admin = createAdminClient()
    const url = new URL(req.url)
    const codigoFiltro = (url.searchParams.get('codigo') || '').trim().toUpperCase()

    const [probRes, npsRes, errosRes] = await Promise.all([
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
      (() => {
        let q = admin
          .from('erros_cliente')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(200)
        if (codigoFiltro) q = q.ilike('codigo', `%${codigoFiltro}%`)
        return q
      })(),
    ])

    if (probRes.error) {
      return Response.json(
        { error: probRes.error.message, problemas: [], nps: [], erros: [] },
        { status: 200 },
      )
    }
    if (npsRes.error) {
      return Response.json(
        { error: npsRes.error.message, problemas: [], nps: [], erros: [] },
        { status: 200 },
      )
    }

    let problemas = (probRes.data || []) as FeedbackProblema[]
    const nps = (npsRes.data || []) as FeedbackNps[]
    const erros = (errosRes.error ? [] : errosRes.data || []) as ErroClienteAdmin[]

    if (codigoFiltro) {
      problemas = problemas.filter((p) => {
        const meta = (p.meta || {}) as Record<string, unknown>
        const cod = String(meta.codigo_erro || meta.codigo || '')
        return (
          cod.toUpperCase().includes(codigoFiltro) ||
          p.descricao.toUpperCase().includes(codigoFiltro)
        )
      })
    }

    const lawyerIds = [
      ...new Set([
        ...problemas.map((p) => p.lawyer_id),
        ...nps.map((n) => n.lawyer_id),
        ...erros.map((e) => e.lawyer_id),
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

    const errosEnriquecidos = erros.map((e) => ({
      ...e,
      lawyer_name: map.get(e.lawyer_id)?.name || null,
      lawyer_email: map.get(e.lawyer_id)?.email || null,
    }))

    return Response.json({
      ok: true,
      problemas: problemasEnriquecidos,
      nps: npsEnriquecidos,
      erros: errosEnriquecidos,
    })
  } catch (e) {
    const err = normalizeAdminSupabaseError(e)
    return Response.json(
      { error: err.message, problemas: [], nps: [], erros: [] },
      { status: 503 },
    )
  }
}
