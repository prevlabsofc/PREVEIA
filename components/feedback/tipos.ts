export type FeedbackProblemaStatus = 'aberto' | 'em_andamento' | 'resolvido'

export type FeedbackProblema = {
  id: string
  lawyer_id: string
  office_id: string | null
  descricao: string
  pagina_atual: string | null
  navegador: string | null
  screenshot_data: string | null
  console_erros: unknown
  meta: Record<string, unknown> | null
  status: FeedbackProblemaStatus
  admin_resposta: string | null
  resolvido_em: string | null
  resolvido_por: string | null
  created_at: string
  updated_at: string
  lawyer_name?: string | null
  lawyer_email?: string | null
}

export type FeedbackNps = {
  id: string
  lawyer_id: string
  office_id: string | null
  nota: number
  comentario: string | null
  gatilho: string
  created_at: string
  lawyer_name?: string | null
  lawyer_email?: string | null
}

export type NpsGatilho = '30_dias' | '3_peticoes' | 'manual'

/** Registro técnico de erro do cliente (tabela erros_cliente). */
export type ErroClienteAdmin = {
  id: string
  codigo: string
  tipo: string
  origem: string | null
  origem_registro: string
  lawyer_id: string
  office_id: string | null
  rota_tela: string | null
  rota_api: string | null
  metodo: string | null
  status_http: number | null
  mensagem_tecnica: string | null
  horario_cliente: string | null
  versao_app: string | null
  navegador: string | null
  sentry_event_id: string | null
  feedback_id: string | null
  created_at: string
  lawyer_name?: string | null
  lawyer_email?: string | null
}
