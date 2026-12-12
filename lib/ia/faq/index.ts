export {
  FAQ_SIMILARIDADE_LIMIAR_DEFAULT,
  FAQ_RPC_LIMIAR_PREFILTRO,
  limiarSimilaridadeFaq,
} from './config'
export {
  perguntaSobreClienteEspecifico,
  type ContextoClienteFaq,
} from './cliente'
export {
  buscarFaqParaPergunta,
  registrarUsoFaq,
  blocoFaqParaPrompt,
} from './buscar'
export {
  carregarConhecimentoFixoCacheavel,
  formatarConhecimentoFixo,
} from './conhecimento-fixo'
export { scoreTextual } from './score'
export {
  STATUS_FAQ,
  faqElegivelParaChat,
  rowParaFaq,
  type StatusFaq,
  type IaFaqItem,
  type FaqMatch,
} from './types'
