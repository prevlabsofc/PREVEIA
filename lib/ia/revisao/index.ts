/**
 * Revisão pós-geração de petição (Prompt M / FASE 3).
 * Haiku + Sonnet em paralelo; não consome cota.
 */

export {
  GRAVIDADES_PONTO,
  FONTES_REVISAO,
  CHAVE_FORM_REVISAO,
  type GravidadePonto,
  type FonteRevisao,
  type PontoAtencaoRevisao,
  type TimingRevisao,
  type ResultadoRevisaoPeticao,
  type InputRevisaoPeticao,
  type PayloadFormRevisao,
  type UsageTokens,
} from './tipos'

export { parsePontosIa, deduplicarPontos, ordenarPorGravidade } from './parse'
export { revisarComHaiku } from './haiku'
export { revisarComSonnet } from './sonnet'
export { orquestrarRevisaoPeticao } from './orquestrar'
export {
  executarRevisaoDocumento,
  dispararRevisaoEmBackground,
  marcarDocumentoEmRevisao,
  type OpcoesDisparoRevisao,
} from './disparar'
