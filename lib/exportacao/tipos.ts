import type { ExportEscopo, ExportStatus } from '@/lib/exportacao/constantes'

export type ExportacaoSolicitacao = {
  id: string
  office_id: string
  lawyer_id: string
  escopo: ExportEscopo
  status: ExportStatus
  storage_bucket: string
  storage_path: string | null
  tamanho_bytes: number | null
  itens_resumo: Record<string, unknown>
  erro_mensagem: string | null
  link_expira_em: string | null
  notificado_em: string | null
  email_enviado_em: string | null
  started_at: string | null
  finished_at: string | null
  created_at: string
  updated_at: string
}

export type ExportItensResumo = {
  peticoes: number
  contratos: number
  modelos: number
  clientes: number
  anexos: number
  falhas?: string[]
}

export type EscopoExportacao = {
  officeId: string
  lawyerId: string
  isOwner: boolean
  escopo: ExportEscopo
  /** Ver todos os clientes do escritório. */
  verTodosClientes: boolean
}
