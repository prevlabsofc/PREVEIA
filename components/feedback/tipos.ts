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
