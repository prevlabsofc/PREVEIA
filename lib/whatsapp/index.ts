export {
  whatsappHabilitado,
  whatsappConfig,
  WHATSAPP_API_VERSION,
} from '@/lib/whatsapp/config'

export {
  verificarAssinaturaMeta,
  verificarChallengeGet,
  enviarTemplateCloudApi,
} from '@/lib/whatsapp/cloud-api'

export {
  telefoneParaE164,
  telefoneValidoE164,
} from '@/lib/whatsapp/telefone'

export {
  podeEnviarWhatsApp,
  obterConsentimentoCliente,
  registrarConsentimento,
} from '@/lib/whatsapp/consentimento'

export {
  enviarTemplateWhatsApp,
  paramsDocumentosPendentes,
  paramsLembretePrazo,
  paramsAndamentoCaso,
  paramsLinkPortal,
} from '@/lib/whatsapp/enviar'

export {
  WHATSAPP_TEMPLATE_NOMES,
  type WhatsAppTemplateId,
  type EnviarTemplateInput,
  type EnviarTemplateResult,
} from '@/lib/whatsapp/tipos'

export {
  criarTokenOptOutWhatsApp,
  verificarTokenOptOutWhatsApp,
  urlOptOutWhatsApp,
} from '@/lib/whatsapp/opt-out-token'

export { processarWebhookWhatsApp } from '@/lib/whatsapp/processar-webhook'

export {
  checarLimiteMensal,
  limiteWhatsAppEscritorio,
  mesRefAgora,
} from '@/lib/whatsapp/custos'
