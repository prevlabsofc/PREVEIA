/**
 * Tipos stub — assinatura digital (Prompt Z5).
 * Integração com provedor pago depende de aprovação do usuário.
 */

export type AssinaturaProvedor = 'zapsign' | 'clicksign'

export type AssinaturaStatus =
  | 'rascunho'
  | 'aguardando_config'
  | 'enviado'
  | 'visualizado'
  | 'assinado'
  | 'recusado'
  | 'expirado'
  | 'cancelado'
  | 'erro'

export type AssinaturaTipoDocumento = 'contrato' | 'procuracao' | 'outro'

export type AssinaturaSigner = {
  nome: string
  email: string
  cpf?: string | null
  papel?: 'cliente' | 'advogado' | 'testemunha' | 'outro'
}

export type AssinaturaEnvelopeStub = {
  id?: string
  officeId: string
  clientId?: string | null
  lawyerId: string
  documentId?: string | null
  tipoDocumento: AssinaturaTipoDocumento
  titulo: string
  provedor: AssinaturaProvedor | 'pendente'
  status: AssinaturaStatus
  signers: AssinaturaSigner[]
}

/** Variáveis de ambiente previstas — NÃO obrigatórias no build. */
export const ENV_ASSINATURA = {
  zapsign: {
    apiToken: 'ZAPSIGN_API_TOKEN',
    webhookSecret: 'ZAPSIGN_WEBHOOK_SECRET',
  },
  clicksign: {
    accessToken: 'CLICKSIGN_ACCESS_TOKEN',
    webhookSecret: 'CLICKSIGN_WEBHOOK_SECRET',
    apiUrl: 'CLICKSIGN_API_URL',
  },
} as const
