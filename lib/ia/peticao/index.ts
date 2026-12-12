/**
 * Pipeline de petição — Prompt L (FASE 3).
 * Modo 'sonnet' (padrão): fluxo atual na rota.
 * Modo 'hibrido': extrair → plano → redação paralela → travas → montagem.
 */

export {
  FLAG_PETICAO_MODO,
  normalizarPeticaoModo,
  resolverPeticaoModo,
  definirPeticaoModo,
} from './modo'

export { gerarPeticaoPipelineHibrido } from './gerar'

export type {
  PeticaoModo,
  ExtracaoPeticao,
  PlanoPeticao,
  SecoesRedacao,
  ResultadoPeticaoHibrida,
  RefacaoRegistro,
} from './tipos'

export { PETICAO_MODO_PADRAO } from './tipos'

export {
  AVISO_CITACAO_PROMPT_K,
  verificarCitacoesPeticao,
} from './citacoes'

export {
  mapaPlaceholdersDeForm,
  preencherPlaceholders,
  PLACEHOLDERS_CLIENTE,
} from './placeholders'
