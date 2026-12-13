/**
 * Tipos e helpers do payload de public.dashboard_resumo().
 */

import {
  calcularTempoEconomizado,
  type DashboardMetricas,
} from '@/lib/dashboard-metricas'
import type { StatusSlice } from '@/components/dashboard/PeticoesStatusDonut'

export type DashboardDocResumo = {
  id: string
  title?: string | null
  agent_type?: string | null
  client_name?: string | null
  created_at: string
  status?: string | null
  form_data?: Record<string, unknown> | null
  lawyer_id?: string | null
  office_id?: string | null
}

export type DashboardPonto = {
  dia: string
  docs: number
  data?: string
  ord?: number
}

export type DashboardResumoPayload = {
  peticoes_total: number
  peticoes_mes: number
  clientes_ativos: number
  clientes_novos_mes: number
  tarefas_abertas: number
  tarefas_atrasadas: number
  prazos_semana: number
  prazo_proximo: string | null
  produtividade_semana: DashboardPonto[]
  ultimos_documentos: DashboardDocResumo[]
  peticoes_status: {
    prontas: number
    revisao: number
    rascunhos: number
  }
}

export function resumoVazio(): DashboardResumoPayload {
  return {
    peticoes_total: 0,
    peticoes_mes: 0,
    clientes_ativos: 0,
    clientes_novos_mes: 0,
    tarefas_abertas: 0,
    tarefas_atrasadas: 0,
    prazos_semana: 0,
    prazo_proximo: null,
    produtividade_semana: [],
    ultimos_documentos: [],
    peticoes_status: { prontas: 0, revisao: 0, rascunhos: 0 },
  }
}

export function resumoParaMetricas(r: DashboardResumoPayload): DashboardMetricas {
  return {
    peticoes: { total: r.peticoes_total, esteMes: r.peticoes_mes },
    clientes: { total: r.clientes_ativos, esteMes: r.clientes_novos_mes },
    tarefas: { abertas: r.tarefas_abertas, atrasadas: r.tarefas_atrasadas },
    prazos: { estaSemana: r.prazos_semana, proximo: r.prazo_proximo },
    tempoEconomizadoHoras: calcularTempoEconomizado(r.peticoes_total),
  }
}

export function statusSlicesDoResumo(
  r: DashboardResumoPayload,
): StatusSlice[] {
  const s = r.peticoes_status || { prontas: 0, revisao: 0, rascunhos: 0 }
  return [
    { nome: 'Prontas', qtd: s.prontas || 0 },
    { nome: 'Em revisão', qtd: s.revisao || 0 },
    { nome: 'Rascunhos', qtd: s.rascunhos || 0 },
  ].filter((x) => x.qtd > 0)
}

export function normalizarResumo(raw: unknown): DashboardResumoPayload {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const status = (o.peticoes_status && typeof o.peticoes_status === 'object'
    ? o.peticoes_status
    : {}) as Record<string, unknown>
  return {
    peticoes_total: Number(o.peticoes_total) || 0,
    peticoes_mes: Number(o.peticoes_mes) || 0,
    clientes_ativos: Number(o.clientes_ativos) || 0,
    clientes_novos_mes: Number(o.clientes_novos_mes) || 0,
    tarefas_abertas: Number(o.tarefas_abertas) || 0,
    tarefas_atrasadas: Number(o.tarefas_atrasadas) || 0,
    prazos_semana: Number(o.prazos_semana) || 0,
    prazo_proximo: typeof o.prazo_proximo === 'string' ? o.prazo_proximo : null,
    produtividade_semana: Array.isArray(o.produtividade_semana)
      ? (o.produtividade_semana as DashboardPonto[])
      : [],
    ultimos_documentos: Array.isArray(o.ultimos_documentos)
      ? (o.ultimos_documentos as DashboardDocResumo[])
      : [],
    peticoes_status: {
      prontas: Number(status.prontas) || 0,
      revisao: Number(status.revisao) || 0,
      rascunhos: Number(status.rascunhos) || 0,
    },
  }
}

/** Monta payload a partir das métricas da API REST (fallback se a RPC falhar). */
export function resumoDeMetricasApi(
  metricas: DashboardMetricas,
): DashboardResumoPayload {
  const base = resumoVazio()
  return {
    ...base,
    peticoes_total: metricas.peticoes.total,
    peticoes_mes: metricas.peticoes.esteMes,
    clientes_ativos: metricas.clientes.total,
    clientes_novos_mes: metricas.clientes.esteMes,
    tarefas_abertas: metricas.tarefas.abertas,
    tarefas_atrasadas: metricas.tarefas.atrasadas,
    prazos_semana: metricas.prazos.estaSemana,
    prazo_proximo: metricas.prazos.proximo,
  }
}
