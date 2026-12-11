import { createClient } from '@supabase/supabase-js'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * KPIs do painel admin (totais de usuários/docs).
 * Somente `lawyers.is_super_admin = true`.
 */
export async function GET(req: Request) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  )

  const agora = new Date()
  const hoje = new Date(agora.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }))
  hoje.setHours(0, 0, 0, 0)
  const semana = new Date()
  semana.setDate(semana.getDate() - 7)
  const mes = new Date()
  mes.setDate(1)
  mes.setHours(0, 0, 0, 0)

  const [
    lawyersCount,
    docsTotal,
    docsHoje,
    docsSemana,
    docsMes,
    cadHoje,
    cadSemana,
    cadMes,
  ] = await Promise.all([
    admin.from('lawyers').select('*', { count: 'exact', head: true }),
    admin.from('documents').select('*', { count: 'exact', head: true }),
    admin.from('documents').select('*', { count: 'exact', head: true }).gte('created_at', hoje.toISOString()),
    admin.from('documents').select('*', { count: 'exact', head: true }).gte('created_at', semana.toISOString()),
    admin.from('documents').select('*', { count: 'exact', head: true }).gte('created_at', mes.toISOString()),
    admin.from('lawyers').select('*', { count: 'exact', head: true }).gte('created_at', hoje.toISOString()),
    admin.from('lawyers').select('*', { count: 'exact', head: true }).gte('created_at', semana.toISOString()),
    admin.from('lawyers').select('*', { count: 'exact', head: true }).gte('created_at', mes.toISOString()),
  ])

  return Response.json({
    ok: true,
    total_lawyers: lawyersCount.count ?? 0,
    total_docs: docsTotal.count ?? 0,
    docs_hoje: docsHoje.count ?? 0,
    docs_semana: docsSemana.count ?? 0,
    docs_mes: docsMes.count ?? 0,
    cadastros_hoje: cadHoje.count ?? 0,
    cadastros_semana: cadSemana.count ?? 0,
    cadastros_mes: cadMes.count ?? 0,
  })
}
