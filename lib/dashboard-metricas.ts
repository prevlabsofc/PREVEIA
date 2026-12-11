/**
 * Cálculo das métricas do dashboard (petições, clientes, tarefas, prazos).
 */

export type DashboardMetricas = {
  peticoes: { total: number; esteMes: number }
  clientes: { total: number; esteMes: number }
  tarefas: { abertas: number; atrasadas: number }
  prazos: { estaSemana: number; proximo: string | null }
  tempoEconomizadoHoras: number
}

export const HORAS_POR_PETICAO = 2

export function inicioDoMes(agora = new Date()): Date {
  return new Date(agora.getFullYear(), agora.getMonth(), 1, 0, 0, 0, 0)
}

/** Segunda 00:00 → domingo 23:59 (semana civil BR). */
export function intervaloSemanaAtual(agora = new Date()): { inicio: Date; fim: Date } {
  const d = new Date(agora)
  d.setHours(0, 0, 0, 0)
  const dia = d.getDay() // 0=domingo
  const diffSegunda = dia === 0 ? -6 : 1 - dia
  const inicio = new Date(d)
  inicio.setDate(d.getDate() + diffSegunda)
  const fim = new Date(inicio)
  fim.setDate(inicio.getDate() + 6)
  fim.setHours(23, 59, 59, 999)
  return { inicio, fim }
}

export function formatarDiaMes(iso: string | null | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso.slice(0, 10) + 'T12:00:00')
  if (Number.isNaN(d.getTime())) return null
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}`
}

export function calcularTempoEconomizado(peticoes: number): number {
  return Math.max(0, Math.round(peticoes * HORAS_POR_PETICAO))
}

export function metricasVazias(): DashboardMetricas {
  return {
    peticoes: { total: 0, esteMes: 0 },
    clientes: { total: 0, esteMes: 0 },
    tarefas: { abertas: 0, atrasadas: 0 },
    prazos: { estaSemana: 0, proximo: null },
    tempoEconomizadoHoras: 0,
  }
}
