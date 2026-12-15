import { sessaoDaRequisicao } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function ymdLocal(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * GET /api/prazos/badge — prazos não concluídos que vencem hoje ou amanhã.
 * Reaproveita a lógica de urgência da página /prazos (diasRestantes ≤ 1).
 */
export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  const amanha = new Date(hoje)
  amanha.setDate(amanha.getDate() + 1)
  const hojeStr = ymdLocal(hoje)
  const amanhaStr = ymdLocal(amanha)

  const { count, error } = await sessao.supabase
    .from('prazos')
    .select('id', { count: 'exact', head: true })
    .eq('lawyer_id', sessao.user.id)
    .eq('concluido', false)
    .or('confirmacao_status.is.null,confirmacao_status.neq.descartado')
    .gte('data_prazo', hojeStr)
    .lte('data_prazo', amanhaStr)

  if (error) {
    console.error('[prazos/badge]', error.message)
    return Response.json({ urgentes: 0 })
  }

  return Response.json({ urgentes: typeof count === 'number' ? count : 0 })
}
