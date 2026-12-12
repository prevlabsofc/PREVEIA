import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import {
  carregarGrupoDoUsuario,
  contarMetricasUnidade,
  montarResumoUnidade,
  periodoUtcAtual,
} from '@/lib/escritorio-grupo'
import { LIMITES_POR_PLANO } from '@/lib/planos/limites'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/escritorio/resumo?filtro=todos|matriz|<office_id>
 */
export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const url = new URL(req.url)
  const filtro = (url.searchParams.get('filtro') || 'todos').trim()
  const preferred = url.searchParams.get('office_id')

  const grupo = await carregarGrupoDoUsuario(
    sessao.supabase,
    sessao.user.id,
    preferred,
  )
  if (!grupo) {
    return Response.json({ error: 'sem_escritorio' }, { status: 404 })
  }

  const { data: memberships } = await sessao.supabase
    .from('office_members')
    .select('office_id, role')
    .eq('lawyer_id', sessao.user.id)

  const roleByOffice = new Map(
    (memberships || []).map((m) => [m.office_id as string, m.role as string]),
  )

  // Membros veem só unidades em que estão; dono/gestor do grupo vê tudo
  let unidadesVisiveis = grupo.unidades
  if (!grupo.podeGerenciarGrupo) {
    const ids = new Set((memberships || []).map((m) => m.office_id as string))
    unidadesVisiveis = grupo.unidades.filter((u) => ids.has(u.id))
    if (unidadesVisiveis.length === 0) {
      unidadesVisiveis = grupo.unidades.filter((u) => u.id === preferred)
    }
  }

  const resumos = await Promise.all(
    unidadesVisiveis.map((u) =>
      montarResumoUnidade(
        sessao.supabase,
        u,
        (roleByOffice.get(u.id) as 'dono' | 'gestor' | 'advogado') || null,
      ),
    ),
  )

  let idsFiltro: string[]
  if (filtro === 'matriz') {
    idsFiltro = [grupo.matriz.id]
  } else if (filtro === 'todos' || !filtro) {
    idsFiltro = unidadesVisiveis.map((u) => u.id)
  } else {
    idsFiltro = unidadesVisiveis.some((u) => u.id === filtro) ? [filtro] : []
  }

  const periodo = await periodoUtcAtual()
  const totais = { filiais: 0, membros: 0, clientes: 0, peticoes_mes: 0, tarefas_abertas: 0 }
  totais.filiais = unidadesVisiveis.filter((u) => u.parent_office_id).length

  for (const id of idsFiltro) {
    const m = await contarMetricasUnidade(sessao.supabase, id, periodo)
    totais.membros += m.membros
    totais.clientes += m.clientes
    totais.peticoes_mes += m.peticoesMes
    totais.tarefas_abertas += m.tarefasAbertas
  }

  // Consumo de cota por unidade (Médio/Enterprise = escopo office compartilhado)
  const limites = LIMITES_POR_PLANO[grupo.plano.planId]
  const officeIdRaiz = grupo.plano.officeIdRaiz || grupo.matriz.id
  const consumoPorUnidade: Record<
    string,
    { peticoes: number; mensagens: number; anexos: number }
  > = {}

  const { data: cotaRows } = await sessao.supabase
    .from('cota_uso')
    .select('office_id, peticoes, mensagens, anexos, escopo')
    .eq('periodo', periodo)
    .in(
      'office_id',
      Array.from(new Set([officeIdRaiz, ...idsFiltro])),
    )

  for (const row of cotaRows || []) {
    const oid = (row.office_id as string) || officeIdRaiz
    consumoPorUnidade[oid] = {
      peticoes: Number(row.peticoes || 0),
      mensagens: Number(row.mensagens || 0),
      anexos: Number(row.anexos || 0),
    }
  }

  // Petições do mês por unidade (já em resumos) como proxy de consumo local
  for (const r of resumos) {
    if (!consumoPorUnidade[r.id]) {
      consumoPorUnidade[r.id] = {
        peticoes: r.peticoes_mes,
        mensagens: 0,
        anexos: 0,
      }
    }
  }

  return Response.json({
    matriz: grupo.matriz,
    filiais: grupo.filiais,
    unidades: resumos,
    totais,
    filtro,
    plano: {
      id: grupo.plano.planId,
      nome: grupo.plano.planNome,
      officeIdRaiz,
      escopoCota: limites.escopoCota,
      peticoesLimite: limites.peticoes,
    },
    consumoPorUnidade,
    podeGerenciarGrupo: grupo.podeGerenciarGrupo,
    podeCriarFilial: grupo.podeCriarFilial,
    periodo,
  })
}
