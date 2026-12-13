/**
 * Checagens antes de a IA aplicar valor automaticamente.
 * Se falhar → NÃO aplica; vai para Fernando (admin_conteudo) aprovar.
 */

import { VARIACAO_MAX_PCT, VARIACAO_MIN_PCT } from './constantes'
import type { ResultadoChecagemValor } from './tipos'

export type EntradaChecagemValor = {
  chave: string
  valorNovo: number
  valorAnterior: number | null
  fonteUrl: string
  trecho: string
  /** Quando há 2 fontes, ambas devem concordar (tolerância relativa). */
  valorSegundaFonte?: number | null
  toleranciaConcordanciaPct?: number
}

const URL_OFICIAL_RE =
  /^https?:\/\/([a-z0-9-]+\.)*(gov\.br|bcb\.gov\.br|ibge\.gov\.br|in\.gov\.br|stj\.jus\.br|stf\.jus\.br|cjf\.jus\.br|jus\.br)\b/i

export function formatoValorValido(valor: number, chave: string): boolean {
  if (!Number.isFinite(valor) || valor <= 0) return false
  if (chave === 'inpc_mes' || chave === 'ipca_mes') {
    // variação mensal típica em % ou índice — aceita 0.01 .. 50
    return valor >= 0.01 && valor <= 50
  }
  if (chave === 'salario_minimo' || chave === 'teto_rgps' || chave === 'limite_rpv') {
    return valor >= 100 && valor <= 200_000
  }
  return valor > 0 && valor < 1_000_000
}

export function fonteUrlOficial(url: string): boolean {
  const u = String(url || '').trim()
  if (!u) return false
  return URL_OFICIAL_RE.test(u)
}

export function trechoPresente(trecho: string): boolean {
  return String(trecho || '').trim().length >= 8
}

export function variacaoDentroDoEsperado(
  valorNovo: number,
  valorAnterior: number | null,
  minPct = VARIACAO_MIN_PCT,
  maxPct = VARIACAO_MAX_PCT,
): boolean {
  if (valorAnterior == null || valorAnterior <= 0) return true
  const pct = ((valorNovo - valorAnterior) / valorAnterior) * 100
  return pct >= minPct && pct <= maxPct
}

export function fontesConcordam(
  a: number,
  b: number | null | undefined,
  toleranciaPct = 0.5,
): boolean {
  if (b == null || !Number.isFinite(b)) return true
  if (a <= 0 || b <= 0) return false
  const diff = (Math.abs(a - b) / a) * 100
  return diff <= toleranciaPct
}

/**
 * Aplica sozinho SE: fonte oficial + checagem OK + (se 2 fontes) concordam.
 */
export function checarAplicacaoAutomatica(
  entrada: EntradaChecagemValor,
): ResultadoChecagemValor {
  if (!fonteUrlOficial(entrada.fonteUrl)) {
    return { ok: false, motivo: 'URL não parece fonte oficial (.gov.br / .jus.br)' }
  }
  if (!trechoPresente(entrada.trecho)) {
    return { ok: false, motivo: 'Trecho da fonte ausente ou muito curto' }
  }
  if (!formatoValorValido(entrada.valorNovo, entrada.chave)) {
    return { ok: false, motivo: `Formato/valor inválido para ${entrada.chave}` }
  }
  if (!variacaoDentroDoEsperado(entrada.valorNovo, entrada.valorAnterior)) {
    return {
      ok: false,
      motivo: `Variação fora da faixa esperada (${VARIACAO_MIN_PCT}% .. ${VARIACAO_MAX_PCT}%)`,
    }
  }
  if (
    !fontesConcordam(
      entrada.valorNovo,
      entrada.valorSegundaFonte,
      entrada.toleranciaConcordanciaPct ?? 0.5,
    )
  ) {
    return { ok: false, motivo: 'Duas fontes não concordam no valor' }
  }
  return { ok: true }
}

/**
 * Vigência: valor novo só vale na data; antes fica agendado.
 */
export function statusPorVigencia(
  vigenciaInicio: string,
  hojeIso?: string,
): 'vigente' | 'agendado' {
  const hoje = hojeIso || new Date().toISOString().slice(0, 10)
  if (vigenciaInicio > hoje) return 'agendado'
  return 'vigente'
}

export function limiteRpvDeSalarioMinimo(salarioMinimo: number): number {
  return Math.round(salarioMinimo * 60 * 100) / 100
}
