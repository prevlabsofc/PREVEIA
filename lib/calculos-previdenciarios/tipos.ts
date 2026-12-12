/** Tipos dos cálculos previdenciários puros (Prompt L). */

export type VinculoCnis = {
  /** Início do vínculo (ISO YYYY-MM-DD ou Date). */
  inicio: string | Date
  /** Fim do vínculo; null = aberto até a DER. */
  fim?: string | Date | null
  /** Se o período conta para carência (contribuição). Default true. */
  contaCarencia?: boolean
  /** Se o período conta para tempo de contribuição. Default true. */
  contaTempo?: boolean
  /** Rótulo opcional (empregador / categoria). */
  rotulo?: string | null
}

export type ResultadoTempoContribuicao = {
  dias: number
  mesesCompletos: number
  anosCompletos: number
  detalhePorVinculo: Array<{
    rotulo: string | null
    dias: number
    inicio: string
    fim: string
  }>
}

export type ResultadoCarencia = {
  meses: number
  suficiente: boolean
  exigida: number
}

export type ResultadoIdade = {
  anos: number
  meses: number
  dias: number
}

export type ContagemPrazo = {
  diasCorridos: number
  mesesCompletos: number
  vencido: boolean
}

/** Chaves canônicas lidas da base jurídica (tipo valor / prefixo regra.). */
export const CHAVES_CALCULO = {
  salarioMinimo: 'valor.salario_minimo',
  tetoInss: 'valor.teto_inss',
  carenciaAposentadoriaIdade: 'regra.carencia.aposentadoria_idade',
  carenciaAposentadoriaTempo: 'regra.carencia.aposentadoria_tempo',
  carenciaAuxilioDoenca: 'regra.carencia.auxilio_doenca',
  carenciaSalarioMaternidade: 'regra.carencia.salario_maternidade',
  idadeMinimaAposentadoriaHomem: 'regra.idade.aposentadoria_homem',
  idadeMinimaAposentadoriaMulher: 'regra.idade.aposentadoria_mulher',
} as const

export type ChaveCalculo = (typeof CHAVES_CALCULO)[keyof typeof CHAVES_CALCULO]

export type MapaValoresRegras = Readonly<Record<string, number>>
