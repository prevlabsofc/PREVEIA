import type { Json } from '@/lib/supabase/database.types'

/** IDs estáveis das tarefas do cron diário consolidado. */
export const CRON_TAREFAS = [
  'armazenamento-lixeira',
  'retencao-lgpd',
  'lembretes-ativacao',
  'cobranca-pix',
  'intimacoes',
  'alerta-custo-ia',
  'monitor-fontes',
  'varredura-modelos',
  'indicacao-recompensas',
] as const

export type CronTarefaId = (typeof CRON_TAREFAS)[number]

export type CronStatus = 'ok' | 'erro' | 'pulado'

export type CronOrigem = 'cron' | 'admin' | 'manual'

export type CronResultadoTarefa = {
  status: CronStatus
  resultado: Json
  erro?: string | null
}

export type CronExecucaoOpts = {
  dry?: boolean
  /** Força execução mesmo se já rodou ok hoje (admin / manual). */
  force?: boolean
  origem?: CronOrigem
  acionadoPor?: string | null
}

export const CRON_TAREFA_LABELS: Record<CronTarefaId, string> = {
  'armazenamento-lixeira': 'Lixeira armazenamento',
  'retencao-lgpd': 'Retenção LGPD',
  'lembretes-ativacao': 'Lembretes ativação',
  'cobranca-pix': 'Cobrança Pix',
  intimacoes: 'Intimações DJEN',
  'alerta-custo-ia': 'Alerta custo IA',
  'monitor-fontes': 'Monitor de fontes',
  'varredura-modelos': 'Varredura modelos',
  'indicacao-recompensas': 'Recompensas indicação',
}

export function isCronTarefaId(v: string): v is CronTarefaId {
  return (CRON_TAREFAS as readonly string[]).includes(v)
}
