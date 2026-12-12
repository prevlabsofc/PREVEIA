/**
 * Eventos PostHog tipados — sem dados pessoais (LGPD).
 * Não incluir e-mail, CPF, NB, nome de cliente ou conteúdo de documentos.
 */

export const AnalyticsEvents = {
  login: 'login',
  cadastro: 'cadastro',
  convite_enviado: 'convite_enviado',
  convite_aceito: 'convite_aceito',
  peticao_gerada: 'peticao_gerada',
  contrato_gerado: 'contrato_gerado',
  analise_gerada: 'analise_gerada',
  chat_mensagem: 'chat_mensagem',
  chat_acao: 'chat_acao',
  anexo_enviado: 'anexo_enviado',
  download: 'download',
  limite_atingido: 'limite_atingido',
  pacote_comprado: 'pacote_comprado',
  upgrade: 'upgrade',
  erro_exibido: 'erro_exibido',
} as const

export type AnalyticsEventName =
  (typeof AnalyticsEvents)[keyof typeof AnalyticsEvents]

export type AnalyticsEventProps = {
  login: { metodo?: 'password' | 'google' }
  cadastro: { com_convite?: boolean }
  convite_enviado: { tipo?: 'email' | 'link' }
  convite_aceito: Record<string, never> | { via?: 'api' | 'registro' | 'pagina' }
  peticao_gerada: {
    modo?: string
    tempo_ms?: number
    agent_type?: string
  }
  contrato_gerado: {
    origem?: 'ui' | 'chat' | 'api'
    modo?: string
  }
  analise_gerada: { ok?: boolean }
  chat_mensagem: { ok?: boolean }
  chat_acao: {
    nome: string
    resultado: 'confirmada' | 'cancelada' | 'bloqueada'
  }
  anexo_enviado: {
    tipo: string
    tamanho: number
  }
  download: {
    formato?: 'pdf' | 'docx' | 'outro'
  }
  limite_atingido: {
    tipo?: string
    codigo?: string
  }
  pacote_comprado: {
    pacote_id?: string
    quantidade?: number
  }
  upgrade: {
    plano?: string
  }
  erro_exibido: {
    fonte?: string
  }
}

export type IdentifyTraits = {
  office_id?: string | null
  plan?: string | null
}
