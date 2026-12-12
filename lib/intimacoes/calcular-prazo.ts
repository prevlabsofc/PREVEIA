/**
 * Cálculo de prazo processual — código (não IA).
 * Dias úteis: pula sáb/dom + feriados nacionais.
 * Reutiliza parse/format de lib/calculos-previdenciarios.
 */

import {
  formatIsoLocal,
  parseDataLocal,
} from '@/lib/calculos-previdenciarios'
import { isDiaUtil, isFeriadoNacional, nomeFeriadoNacional } from './feriados'
import type { ContaPrazoResultado, ContagemPrazoIntimacao } from './tipos'

function formatBr(iso: string): string {
  const d = parseDataLocal(iso)
  if (!d) return iso
  return d.toLocaleDateString('pt-BR')
}

/**
 * Heurística CPC (sem IA) a partir do tipo/teor da comunicação.
 * Valores típicos: contestação/citação/apelação 15 úteis; embargos 5 úteis.
 */
export function inferirPrazoPorTipo(opts: {
  tipoComunicacao: string
  tipoDocumento?: string
  resumo?: string
}): { dias: number; contagem: ContagemPrazoIntimacao; motivo: string } {
  const blob = `${opts.tipoComunicacao} ${opts.tipoDocumento || ''} ${opts.resumo || ''}`.toLowerCase()

  if (/embargo/.test(blob)) {
    return { dias: 5, contagem: 'uteis', motivo: 'Embargos de declaração — 5 dias úteis (CPC art. 1.023)' }
  }
  if (/cita[cç][aã]o/.test(blob) || /contesta/.test(blob)) {
    return { dias: 15, contagem: 'uteis', motivo: 'Citação/contestação — 15 dias úteis (CPC art. 335)' }
  }
  if (/apura[cç][aã]o|agravo|apela[cç][aã]o|recurso/.test(blob)) {
    return { dias: 15, contagem: 'uteis', motivo: 'Recurso/agravo/apelação — 15 dias úteis (CPC)' }
  }
  if (/r[eé]plica|contrarra|contrarrazo/.test(blob)) {
    return { dias: 15, contagem: 'uteis', motivo: 'Réplica/contrarrazões — 15 dias úteis' }
  }
  if (/manifesta|vista|intima[cç][aã]o/.test(blob)) {
    return { dias: 15, contagem: 'uteis', motivo: 'Intimação/manifestação — 15 dias úteis (padrão CPC)' }
  }
  if (/audi[eê]ncia|per[ií]cia/.test(blob)) {
    return { dias: 0, contagem: 'corridos', motivo: 'Audiência/perícia — data do ato (sem prazo corrido genérico)' }
  }

  return { dias: 15, contagem: 'uteis', motivo: 'Padrão processual — 15 dias úteis' }
}

/** Soma N dias corridos a partir da data-base (inclusive do deslocamento). */
export function somarDiasCorridos(dataBase: string, dias: number): ContaPrazoResultado | null {
  const base = parseDataLocal(dataBase)
  if (!base || !Number.isFinite(dias) || dias < 0) return null
  const out = new Date(base.getFullYear(), base.getMonth(), base.getDate())
  out.setDate(out.getDate() + Math.floor(dias))
  const dataPrazo = formatIsoLocal(out)
  return {
    dataBase: dataBase.slice(0, 10),
    dias: Math.floor(dias),
    contagem: 'corridos',
    dataPrazo,
    feriadosPulados: [],
    contaTexto: `Base ${formatBr(dataBase)} + ${Math.floor(dias)} dia(s) corrido(s) → vencimento ${formatBr(dataPrazo)}.`,
  }
}

/**
 * Soma N dias úteis a partir do dia seguinte à data-base.
 * Conta só dias úteis; registra feriados nacionais pulados.
 */
export function somarDiasUteisComFeriados(
  dataBase: string,
  dias: number,
): ContaPrazoResultado | null {
  const base = parseDataLocal(dataBase)
  if (!base || !Number.isFinite(dias) || dias < 0) return null
  const n = Math.floor(dias)
  if (n === 0) {
    const iso = formatIsoLocal(base)
    return {
      dataBase: iso,
      dias: 0,
      contagem: 'uteis',
      dataPrazo: iso,
      feriadosPulados: [],
      contaTexto: `Sem prazo em dias — data do ato ${formatBr(iso)}.`,
    }
  }

  const cursor = new Date(base.getFullYear(), base.getMonth(), base.getDate())
  let restantes = n
  const feriadosPulados: string[] = []
  let guard = 0

  while (restantes > 0 && guard < 400) {
    guard += 1
    cursor.setDate(cursor.getDate() + 1)
    if (isFeriadoNacional(cursor)) {
      const nome = nomeFeriadoNacional(cursor)
      feriadosPulados.push(`${formatIsoLocal(cursor)}${nome ? ` (${nome})` : ''}`)
      continue
    }
    if (!isDiaUtil(cursor)) continue
    restantes -= 1
  }

  const dataPrazo = formatIsoLocal(cursor)
  const feriadosTxt =
    feriadosPulados.length > 0
      ? ` Feriados nacionais pulados: ${feriadosPulados.join(', ')}.`
      : ' Nenhum feriado nacional no intervalo.'

  return {
    dataBase: dataBase.slice(0, 10),
    dias: n,
    contagem: 'uteis',
    dataPrazo,
    feriadosPulados,
    contaTexto:
      `Base ${formatBr(dataBase)} (disponibilização) + ${n} dia(s) útil(eis), ` +
      `contando a partir do dia seguinte, excluindo sáb/dom e feriados nacionais ` +
      `→ vencimento ${formatBr(dataPrazo)}.${feriadosTxt}`,
  }
}

export function calcularPrazoIntimacao(opts: {
  dataDisponibilizacao: string
  dias: number
  contagem: ContagemPrazoIntimacao
}): ContaPrazoResultado | null {
  const dataBase = opts.dataDisponibilizacao.trim().slice(0, 10)
  const dias = Math.floor(Number(opts.dias))
  if (!parseDataLocal(dataBase) || !Number.isFinite(dias) || dias < 0) return null

  if (opts.contagem === 'corridos') return somarDiasCorridos(dataBase, dias)
  return somarDiasUteisComFeriados(dataBase, dias)
}

/**
 * Combina heurística local com sugestão da IA (se houver).
 * Preferência: dias/contagem da IA quando razoáveis (1–90); senão heurística.
 */
export function resolverParametrosPrazo(opts: {
  tipoComunicacao: string
  tipoDocumento?: string
  resumo?: string
  prazoDiasIa?: number | null
  contagemIa?: ContagemPrazoIntimacao | null
}): { dias: number; contagem: ContagemPrazoIntimacao; motivo: string } {
  const local = inferirPrazoPorTipo(opts)
  const diasIa = opts.prazoDiasIa
  if (
    typeof diasIa === 'number' &&
    Number.isFinite(diasIa) &&
    diasIa >= 0 &&
    diasIa <= 90
  ) {
    const contagem: ContagemPrazoIntimacao =
      opts.contagemIa === 'corridos' || opts.contagemIa === 'uteis'
        ? opts.contagemIa
        : local.contagem
    return {
      dias: Math.floor(diasIa),
      contagem,
      motivo: `Parâmetros da triagem IA (${Math.floor(diasIa)} ${contagem}), validados pelo código`,
    }
  }
  return local
}
