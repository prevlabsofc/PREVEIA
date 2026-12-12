/**
 * Converte extrato CNIS revisado → VinculoCnis + carência por competências.
 */

import {
  calcularCarencia,
  calcularTempoContribuicao,
  type ResultadoCarencia,
  type ResultadoTempoContribuicao,
  type VinculoCnis,
} from '@/lib/calculos-previdenciarios'
import type {
  CnisRemuneracaoExtraida,
  CnisVinculoExtraido,
} from './tipos'

export function cnisParaVinculosCalculo(
  vinculos: readonly CnisVinculoExtraido[],
): VinculoCnis[] {
  return vinculos
    .filter((v) => v.inicio)
    .map((v) => ({
      inicio: v.inicio as string,
      fim: v.fim || null,
      rotulo: v.empregador || null,
      contaCarencia: true,
      contaTempo: true,
    }))
}

/** Meses distintos com remuneração informada (carência por competência). */
export function competenciasComContribuicao(
  remuneracoes: readonly CnisRemuneracaoExtraida[],
): string[] {
  const set = new Set<string>()
  for (const r of remuneracoes) {
    if (!/^\d{4}-\d{2}$/.test(r.competencia)) continue
    // Competência sem valor ainda conta se veio do CNIS (contribuição zerada ≠ ausência)
    set.add(r.competencia)
  }
  return [...set].sort()
}

export function calcularCarenciaPorCompetencias(
  remuneracoes: readonly CnisRemuneracaoExtraida[],
  carenciaExigidaMeses: number,
): ResultadoCarencia {
  const meses = competenciasComContribuicao(remuneracoes).length
  return {
    meses,
    exigida: carenciaExigidaMeses,
    suficiente: meses >= carenciaExigidaMeses,
  }
}

export function resumoCalculosCnis(opts: {
  vinculos: readonly CnisVinculoExtraido[]
  remuneracoes: readonly CnisRemuneracaoExtraida[]
  der: string | Date
  carenciaExigidaMeses: number
}): {
  tempo: ResultadoTempoContribuicao
  carenciaPorVinculos: ResultadoCarencia
  carenciaPorCompetencias: ResultadoCarencia
  competencias: string[]
} {
  const vs = cnisParaVinculosCalculo(opts.vinculos)
  const tempo = calcularTempoContribuicao(vs, opts.der)
  const carenciaPorVinculos = calcularCarencia(vs, opts.der, opts.carenciaExigidaMeses)
  const competencias = competenciasComContribuicao(opts.remuneracoes)
  const carenciaPorCompetencias = calcularCarenciaPorCompetencias(
    opts.remuneracoes,
    opts.carenciaExigidaMeses,
  )
  return { tempo, carenciaPorVinculos, carenciaPorCompetencias, competencias }
}
