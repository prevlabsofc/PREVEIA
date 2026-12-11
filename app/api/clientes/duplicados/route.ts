import { agruparDuplicadosPorCpf, type ClienteCpfResumo } from '@/lib/clientes-cpf'
import { sessaoComAcesso } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { sessao, acesso } = contexto
  if (!acesso.acessoTotal) {
    return Response.json({ error: 'cargo_sem_permissao' }, { status: 403 })
  }

  let q = sessao.supabase
    .from('clients')
    .select('id, name, cpf, office_id, lawyer_id, created_at, status')
    .not('cpf', 'is', null)
    .order('created_at', { ascending: true })
    .limit(5000)

  if (acesso.officeId) {
    q = q.eq('office_id', acesso.officeId)
  } else {
    q = q.eq('lawyer_id', sessao.user.id)
  }

  const { data, error } = await q
  if (error) return Response.json({ error: 'erro_consulta', detalhe: error.message }, { status: 500 })

  const grupos = agruparDuplicadosPorCpf((data ?? []) as ClienteCpfResumo[], acesso.officeId)

  return Response.json(
    { grupos, office_id: acesso.officeId },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
