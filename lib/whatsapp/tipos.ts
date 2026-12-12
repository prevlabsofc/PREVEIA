/** Tipos canônicos WhatsApp Cloud API (Marple Z3). */

export type WhatsAppConsentStatus = 'opted_in' | 'opted_out'

export type WhatsAppConsentOrigem =
  | 'portal_aceite'
  | 'cadastro'
  | 'ficha'
  | 'opt_out_link'
  | 'opt_out_reply'
  | 'sistema'

export type WhatsAppTemplateId =
  | 'documentos_pendentes'
  | 'lembrete_prazo'
  | 'andamento_caso'
  | 'link_portal'

/** Nomes enviados à Meta (aprovados no Business Manager). */
export const WHATSAPP_TEMPLATE_NOMES: Record<WhatsAppTemplateId, string> = {
  documentos_pendentes: 'marple_documentos_pendentes',
  lembrete_prazo: 'marple_lembrete_prazo',
  andamento_caso: 'marple_andamento_caso',
  link_portal: 'marple_link_portal',
}

export type WhatsAppCategoriaConversa =
  | 'utility'
  | 'marketing'
  | 'authentication'
  | 'service'

export type WhatsAppMsgStatus =
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed'
  | 'received'

export type WhatsAppDirecao = 'outbound' | 'inbound'

export type TemplateParam = {
  type: 'text'
  text: string
}

export type EnviarTemplateInput = {
  officeId: string
  clientId: string
  telefoneE164: string
  templateId: WhatsAppTemplateId
  /** Variáveis do corpo do template ({{1}}, {{2}}, …). */
  parametros: string[]
  /** Idioma do template aprovado na Meta. */
  idioma?: string
  categoria?: WhatsAppCategoriaConversa
  /** Contexto livre (portal URL, tarefa, etc.). */
  meta?: Record<string, unknown>
}

export type EnviarTemplateResult =
  | {
      ok: true
      mensagemId: string
      wamid: string | null
      conversaId: string | null
      novaConversa: boolean
    }
  | {
      ok: false
      codigo:
        | 'desligado'
        | 'sem_opt_in'
        | 'opt_out'
        | 'limite'
        | 'telefone_invalido'
        | 'api_erro'
        | 'config'
      erro: string
      uso?: { atual: number; limite: number }
    }

export type WebhookStatusEvent = {
  wamid: string
  status: 'sent' | 'delivered' | 'read' | 'failed'
  timestamp: string
  recipientId: string | null
  conversationId: string | null
  conversationCategory: WhatsAppCategoriaConversa | null
  pricingBillable: boolean | null
  errorCode: string | null
  errorMessage: string | null
}

export type WebhookInboundMessage = {
  wamid: string
  from: string
  timestamp: string
  type: string
  text: string | null
  raw: Record<string, unknown>
}
