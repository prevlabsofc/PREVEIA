/**
 * Análise previdenciária — Prompt P (FASE 3).
 * Usa a mesma flag offices.peticao_modo ('sonnet' | 'hibrido').
 */

export { gerarAnalisePrevidenciaria } from './gerar'
export { calcularAnaliseCaso, parseTempoContribuicaoDias } from './calculos-caso'
export { montarTextoAnaliseHibrida } from './montar'
export {
  carregarBaseLegalVigente,
  formatarBaseLegalParaPrompt,
  INSTRUCOES_FIXAS_ANALISE,
} from './base-legal'

export type {
  AnaliseModo,
  EntradaAnalise,
  ResultadoAnalise,
  ResultadoCalculosAnalise,
  PartesAnaliseHibrida,
  RegraTransicaoAvaliacao,
  UsageAnalise,
} from './tipos'
