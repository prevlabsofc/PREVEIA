export type {
  AssinaturaProvedor,
  AssinaturaStatus,
  AssinaturaTipoDocumento,
  AssinaturaSigner,
  AssinaturaEnvelopeStub,
} from './tipos'
export { ENV_ASSINATURA } from './tipos'

export {
  PROVEDOR_RECOMENDADO,
  provedorConfigurado,
  enviarParaAssinatura,
  processarWebhookStub,
} from './provedor'
