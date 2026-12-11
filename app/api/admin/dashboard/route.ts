import { createClient } from '@supabase/supabase-js'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Payload agregado do painel admin (KPIs, docs, tickets, newsletter, logs).
 * Substitui selects client-side cross-tenant. Somente is_super_admin.
 */
export async function GET(req: Request) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || serviceKey.split('.').length !== 3) {
    return Response.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY inválida ou ausente no ambiente' },
      { status: 503 },
    )
  }

  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, serviceKey, {
    auth: { persistSession: false },
  })

  const agora = new Date()
  const hoje = new Date(agora.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }))
  hoje.setHours(0, 0, 0, 0)
  const semana = new Date()
  semana.setDate(semana.getDate() - 7)
  const mes = new Date()
  mes.setDate(1)
  mes.setHours(0, 0, 0, 0)

  const [
    docsTotal,
    docsHoje,
    docsSemana,
    docsMes,
    cadHoje,
    cadSemana,
    cadMes,
    ativos,
    allDocsIds,
    allDocsData,
    tickets,
    subs,
    envios,
    lembretes,
    docsAtiv,
    logs,
  ] = await Promise.all([
    admin.from('documents').select('*', { count: 'exact', head: true }),
    admin.from('documents').select('*', { count: 'exact', head: true }).gte('created_at', hoje.toISOString()),
    admin.from('documents').select('*', { count: 'exact', head: true }).gte('created_at', semana.toISOString()),
    admin.from('documents').select('*', { count: 'exact', head: true }).gte('created_at', mes.toISOString()),
    admin.from('lawyers').select('*', { count: 'exact', head: true }).gte('created_at', hoje.toISOString()),
    admin.from('lawyers').select('*', { count: 'exact', head: true }).gte('created_at', semana.toISOString()),
    admin.from('lawyers').select('*', { count: 'exact', head: true }).gte('created_at', mes.toISOString()),
    admin.from('documents').select('lawyer_id').gte('created_at', mes.toISOString()),
    admin.from('documents').select('lawyer_id'),
    admin.from('documents').select('*').order('created_at', { ascending: false }).limit(100),
    admin.from('support_tickets').select('*').order('created_at', { ascending: false }),
    admin.from('newsletter_subscribers').select('*').order('created_at', { ascending: false }).limit(200),
    admin.from('newsletter_envios').select('*').order('created_at', { ascending: false }).limit(50),
    admin
      .from('email_lembretes')
      .select('id, user_id, tipo, etapa, enviado_em, aberto_em, clicado_em')
      .order('enviado_em', { ascending: false })
      .limit(2000),
    admin.from('documents').select('lawyer_id, created_at').limit(5000),
    admin.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100),
  ])

  return Response.json({
    ok: true,
    total_docs: docsTotal.count ?? 0,
    docs_hoje: docsHoje.count ?? 0,
    docs_semana: docsSemana.count ?? 0,
    docs_mes: docsMes.count ?? 0,
    cadastros_hoje: cadHoje.count ?? 0,
    cadastros_semana: cadSemana.count ?? 0,
    cadastros_mes: cadMes.count ?? 0,
    docs_ativos_mes: ativos.data || [],
    docs_por_lawyer: allDocsIds.data || [],
    documentos: allDocsData.data || [],
    tickets: tickets.data || [],
    newsletter_subscribers: subs.data || [],
    newsletter_envios: envios.data || [],
    email_lembretes: lembretes.data || [],
    docs_ativacao: docsAtiv.data || [],
    audit_logs: logs.data || [],
  })
}
