import {
  diasEntre,
  formatIsoLocal,
  mesesCompletosPorDias,
  parseDataLocal,
} from './datas'
import type {
  ResultadoCarencia,
  ResultadoTempoContribuicao,
  VinculoCnis,
} from './tipos'

function intervaloVinculo(
  v: VinculoCnis,
  der: Date,
): { inicio: Date; fim: Date } | null {
  const inicio = parseDataLocal(v.inicio)
  if (!inicio) return null
  const fimRaw = v.fim != null && v.fim !== '' ? parseDataLocal(v.fim) : der
  if (!fimRaw) return null
  const fim = fimRaw.getTime() > der.getTime() ? der : fimRaw
  if (fim.getTime() < inicio.getTime()) return null
  return { inicio, fim }
}

/** Tempo de contribuição a partir dos vínculos CNIS até a DER. */
export function calcularTempoContribuicao(
  vinculos: readonly VinculoCnis[],
  der: Date | string,
): ResultadoTempoContribuicao {
  const derDt = parseDataLocal(der)
  if (!derDt) {
    return { dias: 0, mesesCompletos: 0, anosCompletos: 0, detalhePorVinculo: [] }
  }

  let dias = 0
  const detalhe: ResultadoTempoContribuicao['detalhePorVinculo'] = []

  for (const v of vinculos) {
    if (v.contaTempo === false) continue
    const iv = intervaloVinculo(v, derDt)
    if (!iv) continue
    const d = diasEntre(iv.inicio, iv.fim, { inclusivo: true })
    dias += d
    detalhe.push({
      rotulo: v.rotulo ?? null,
      dias: d,
      inicio: formatIsoLocal(iv.inicio),
      fim: formatIsoLocal(iv.fim),
    })
  }

  const mesesCompletos = mesesCompletosPorDias(dias)
  return {
    dias,
    mesesCompletos,
    anosCompletos: Math.floor(mesesCompletos / 12),
    detalhePorVinculo: detalhe,
  }
}

/**
 * Carência em meses: cada mês com contribuição (aprox. 30 dias) conta 1.
 * `exigida` vem da base jurídica — nunca hardcoded aqui.
 */
export function calcularCarencia(
  vinculos: readonly VinculoCnis[],
  der: Date | string,
  carenciaExigidaMeses: number,
): ResultadoCarencia {
  const tempo = calcularTempoContribuicao(
    vinculos.map((v) => ({
      ...v,
      contaTempo: v.contaCarencia !== false,
    })),
    der,
  )
  const meses = tempo.mesesCompletos
  return {
    meses,
    exigida: carenciaExigidaMeses,
    suficiente: meses >= carenciaExigidaMeses,
  }
}
