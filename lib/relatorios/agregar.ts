/**
 * Agregações de relatórios (só contagens — sem PII de clientes).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { precoPlanoBrl } from '@/lib/ia/usage'
import type {
  CustoIaEscritorio,
  EscritorioRanking,
  PeriodoPreset,
  RelatorioCompleto,
  RelatorioFiltro,
  RiscoRetencao,
  UsoGeral,
  UsoPorRecurso,
  UsoRecursoItem,
} from './tipos'

const RECURSOS_ESPERADOS = ['doc_rapido', 'orientacao', 'cartilha', 'secao'] as const

export function resolverPeriodo(
  preset: PeriodoPreset,
  customInicio?: string | null,
  customFim?: string | null,
): RelatorioFiltro {
  const fim = customFim ? new Date(customFim) : new Date()
  let inicio: Date
  if (preset === 'custom' && customInicio) {
    inicio = new Date(customInicio)
  } else {
    const dias = preset === '7d' ? 7 : preset === '90d' ? 90 : 30
    inicio = new Date(fim.getTime() - dias * 24 * 60 * 60 * 1000)
  }
  return {
    preset,
    inicio: inicio.toISOString(),
    fim: fim.toISOString(),
  }
}

function diasEntre(a: Date, b: Date): number {
  return Math.floor((b.getTime() - a.getTime()) / (24 * 60 * 60 * 1000))
}

export async function montarRelatorio(
  sb: SupabaseClient,
  filtro: RelatorioFiltro,
): Promise<RelatorioCompleto> {
  const officeFilter = filtro.officeId || null
  const agora = new Date()

  let officesQuery = sb.from('offices').select('id, nome, owner_id')
  if (officeFilter) officesQuery = officesQuery.eq('id', officeFilter)
  const { data: offices } = await officesQuery.limit(2000)
  const officeList = offices || []
  const officeMap = new Map(
    officeList.map((o) => [o.id as string, String((o as { nome?: string }).nome || '—')]),
  )

  let lawyersQ = sb
    .from('lawyers')
    .select('id, office_id, last_seen, last_login, plan, status')
  if (officeFilter) lawyersQ = lawyersQ.eq('office_id', officeFilter)
  const { data: lawyers } = await lawyersQ.limit(5000)
  const lawyerList = lawyers || []

  const ativos = lawyerList.filter((l) => {
    const st = String((l as { status?: string }).status || 'ativo').toLowerCase()
    return !['inativo', 'bloqueado', 'excluido', 'suspended'].includes(st)
  })

  const seen = (l: { last_seen?: string | null; last_login?: string | null }) =>
    l.last_seen || l.last_login || null

  const usuariosAtivosDiario = ativos.filter((l) => {
    const s = seen(l as { last_seen?: string | null; last_login?: string | null })
    if (!s) return false
    return diasEntre(new Date(s), agora) < 1
  }).length
  const usuariosAtivosSemanal = ativos.filter((l) => {
    const s = seen(l as { last_seen?: string | null; last_login?: string | null })
    if (!s) return false
    return diasEntre(new Date(s), agora) < 7
  }).length
  const usuariosAtivosMensal = ativos.filter((l) => {
    const s = seen(l as { last_seen?: string | null; last_login?: string | null })
    if (!s) return false
    return diasEntre(new Date(s), agora) < 30
  }).length

  const escritoriosComAtivo = new Set(
    ativos
      .filter((l) => {
        const s = seen(l as { last_seen?: string | null; last_login?: string | null })
        if (!s) return false
        return new Date(s) >= new Date(filtro.inicio)
      })
      .map((l) => (l as { office_id?: string | null }).office_id)
      .filter(Boolean),
  )

  let docsQ = sb
    .from('documents')
    .select('id, agent_type, created_at, office_id')
    .gte('created_at', filtro.inicio)
    .lte('created_at', filtro.fim)
    .limit(8000)
  if (officeFilter) docsQ = docsQ.eq('office_id', officeFilter)
  const { data: docs } = await docsQ
  const docList = docs || []

  const peticoes = docList.filter((d) =>
    /petic/i.test(String((d as { agent_type?: string }).agent_type || '')),
  ).length
  const contratos = docList.filter((d) =>
    /contrat|procur/i.test(String((d as { agent_type?: string }).agent_type || '')),
  ).length
  const analises = docList.filter((d) =>
    /analise/i.test(String((d as { agent_type?: string }).agent_type || '')),
  ).length

  let usageQ = sb
    .from('ia_usage')
    .select('id, acao, office_id, custo_brl, created_at, user_id')
    .gte('created_at', filtro.inicio)
    .lte('created_at', filtro.fim)
    .limit(10000)
  if (officeFilter) usageQ = usageQ.eq('office_id', officeFilter)
  const { data: usage } = await usageQ
  const usageList = usage || []

  const mensagens = usageList.filter((u) =>
    /chat|mensagem|assistente/i.test(String((u as { acao?: string }).acao || '')),
  ).length

  const usoGeral: UsoGeral = {
    escritoriosAtivos: escritoriosComAtivo.size || officeList.length,
    usuariosAtivosDiario,
    usuariosAtivosSemanal,
    usuariosAtivosMensal,
    peticoes,
    mensagens,
    contratos,
    analises,
    documentosGerados: docList.length,
  }

  // uso_eventos
  let evQ = sb
    .from('uso_eventos')
    .select('recurso, acao, office_id, created_at')
    .gte('created_at', filtro.inicio)
    .lte('created_at', filtro.fim)
    .limit(10000)
  if (officeFilter) evQ = evQ.eq('office_id', officeFilter)
  const { data: eventos } = await evQ
  const evList = eventos || []

  const agg = new Map<string, UsoRecursoItem>()
  for (const e of evList) {
    const recurso = String((e as { recurso?: string }).recurso || 'outro')
    const acao = String((e as { acao?: string }).acao || 'ver')
    const k = `${recurso}|${acao}`
    const cur = agg.get(k) || { recurso, acao, total: 0 }
    cur.total += 1
    agg.set(k, cur)
  }
  const totais = [...agg.values()].sort((a, b) => b.total - a.total)
  const usados = new Set(totais.map((t) => t.recurso))
  const nuncaUsados = RECURSOS_ESPERADOS.filter((r) => !usados.has(r))
  const usoPorRecurso: UsoPorRecurso = {
    totais,
    maisUsados: totais.slice(0, 10),
    nuncaUsados: [...nuncaUsados],
  }

  // personalizacao desligada por office
  const { data: pers } = await sb
    .from('personalizacao')
    .select('office_id, chave, ativo')
    .eq('escopo', 'office')
    .eq('ativo', false)
    .limit(5000)
  const desligadasPorOffice = new Map<string, string[]>()
  for (const p of pers || []) {
    const oid = String((p as { office_id?: string }).office_id || '')
    if (!oid) continue
    const arr = desligadasPorOffice.get(oid) || []
    arr.push(String((p as { chave?: string }).chave || ''))
    desligadasPorOffice.set(oid, arr)
  }

  // cota_uso período atual
  const periodo = `${agora.getUTCFullYear()}-${String(agora.getUTCMonth() + 1).padStart(2, '0')}`
  const { data: cotas } = await sb
    .from('cota_uso')
    .select('office_id, peticoes, mensagens, contratos_ia, escopo')
    .eq('periodo', periodo)
    .eq('escopo', 'office')
    .limit(2000)
  const cotaMap = new Map<string, number>()
  for (const c of cotas || []) {
    const oid = String((c as { office_id?: string }).office_id || '')
    const usada =
      Number((c as { peticoes?: number }).peticoes || 0) +
      Number((c as { mensagens?: number }).mensagens || 0) +
      Number((c as { contratos_ia?: number }).contratos_ia || 0)
    cotaMap.set(oid, usada)
  }

  const usosPorOffice = new Map<string, number>()
  for (const e of evList) {
    const oid = String((e as { office_id?: string }).office_id || '')
    if (!oid) continue
    usosPorOffice.set(oid, (usosPorOffice.get(oid) || 0) + 1)
  }
  for (const u of usageList) {
    const oid = String((u as { office_id?: string }).office_id || '')
    if (!oid) continue
    usosPorOffice.set(oid, (usosPorOffice.get(oid) || 0) + 1)
  }

  const ultimoPorOffice = new Map<string, string>()
  for (const l of lawyerList) {
    const oid = String((l as { office_id?: string | null }).office_id || '')
    if (!oid) continue
    const s = seen(l as { last_seen?: string | null; last_login?: string | null })
    if (!s) continue
    const prev = ultimoPorOffice.get(oid)
    if (!prev || s > prev) ultimoPorOffice.set(oid, s)
  }

  const planoPorOffice = new Map<string, string>()
  for (const l of lawyerList) {
    const oid = String((l as { office_id?: string | null }).office_id || '')
    const plan = String((l as { plan?: string | null }).plan || '')
    if (oid && plan && !planoPorOffice.has(oid)) planoPorOffice.set(oid, plan)
  }

  const porEscritorio: EscritorioRanking[] = officeList.map((o) => {
    const id = o.id as string
    return {
      officeId: id,
      nome: officeMap.get(id) || '—',
      usos: usosPorOffice.get(id) || 0,
      ultimoAcesso: ultimoPorOffice.get(id) || null,
      cotaUsada: cotaMap.get(id) || 0,
      cotaLimite: null,
      funcoesDesligadas: desligadasPorOffice.get(id) || [],
      plano: planoPorOffice.get(id) || null,
    }
  }).sort((a, b) => b.usos - a.usos)

  const custoMap = new Map<string, { custo: number; chamadas: number }>()
  for (const u of usageList) {
    const oid = String((u as { office_id?: string }).office_id || '')
    if (!oid) continue
    const cur = custoMap.get(oid) || { custo: 0, chamadas: 0 }
    cur.custo += Number((u as { custo_brl?: number }).custo_brl || 0)
    cur.chamadas += 1
    custoMap.set(oid, cur)
  }

  const custoIa: CustoIaEscritorio[] = [...custoMap.entries()].map(([oid, v]) => {
    const plano = planoPorOffice.get(oid) || 'trial'
    const receita = precoPlanoBrl(plano)
    return {
      officeId: oid,
      nome: officeMap.get(oid) || '—',
      custoBrl: Math.round(v.custo * 100) / 100,
      chamadas: v.chamadas,
      receitaEstimadaBrl: receita,
      margemBrl: Math.round((receita - v.custo) * 100) / 100,
      plano,
    }
  }).sort((a, b) => b.custoBrl - a.custoBrl)

  const retencaoRisco: RiscoRetencao[] = porEscritorio
    .map((e) => {
      const dias = e.ultimoAcesso
        ? diasEntre(new Date(e.ultimoAcesso), agora)
        : 999
      return {
        officeId: e.officeId,
        nome: e.nome,
        ultimoAcesso: e.ultimoAcesso,
        diasSemUso: dias,
      }
    })
    .filter((r) => r.diasSemUso >= 7)
    .sort((a, b) => b.diasSemUso - a.diasSemUso)

  return {
    filtro: { ...filtro, officeId: officeFilter },
    usoGeral,
    usoPorRecurso,
    porEscritorio,
    custoIa,
    retencaoRisco,
  }
}
