/**
 * Persistência e consulta de cron_execucoes.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '@/lib/supabase/database.types'
import type {
  CronOrigem,
  CronStatus,
  CronTarefaId,
} from '@/lib/cron/tipos'

type AdminClient = SupabaseClient<Database>

/** Dia civil em America/Sao_Paulo (YYYY-MM-DD). */
export function diaBrt(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}

/** Início/fim do dia BRT em ISO (UTC). */
export function janelaDiaBrt(d = new Date()): { inicio: string; fim: string } {
  const ymd = diaBrt(d)
  // meia-noite BRT = 03:00 UTC (sem horário de verão desde 2019)
  const inicio = new Date(`${ymd}T03:00:00.000Z`)
  const fim = new Date(inicio.getTime() + 24 * 60 * 60 * 1000)
  return { inicio: inicio.toISOString(), fim: fim.toISOString() }
}

export async function jaExecutouOkHoje(
  admin: AdminClient,
  tarefa: CronTarefaId,
): Promise<boolean> {
  const { inicio, fim } = janelaDiaBrt()
  const { data, error } = await admin
    .from('cron_execucoes')
    .select('id')
    .eq('tarefa', tarefa)
    .eq('status', 'ok')
    .gte('inicio', inicio)
    .lt('inicio', fim)
    .limit(1)

  if (error) {
    // Migration pendente — não bloquear o cron
    if (/does not exist|schema cache|cron_execucoes/i.test(error.message)) {
      return false
    }
    console.warn('[cron/execucoes] jaExecutouOkHoje', error.message)
    return false
  }
  return Boolean(data && data.length > 0)
}

export async function registrarExecucao(
  admin: AdminClient,
  opts: {
    tarefa: CronTarefaId | string
    status: CronStatus
    inicio: Date
    fim: Date
    resultado: Json
    erro?: string | null
    origem?: CronOrigem
    acionadoPor?: string | null
  },
): Promise<void> {
  const duracao_ms = Math.max(0, opts.fim.getTime() - opts.inicio.getTime())
  const { error } = await admin.from('cron_execucoes').insert({
    tarefa: opts.tarefa,
    status: opts.status,
    inicio: opts.inicio.toISOString(),
    fim: opts.fim.toISOString(),
    duracao_ms,
    resultado: opts.resultado,
    erro: opts.erro || null,
    origem: opts.origem || 'cron',
    acionado_por: opts.acionadoPor || null,
  })

  if (error) {
    console.warn('[cron/execucoes] insert falhou:', error.message)
  }
}

export type CronExecucaoRow = {
  id: string
  tarefa: string
  status: string
  inicio: string
  fim: string
  duracao_ms: number
  resultado: Json
  erro: string | null
  origem: string
  acionado_por: string | null
  created_at: string
}

export async function listarUltimasExecucoes(
  admin: AdminClient,
  limite = 50,
): Promise<{ rows: CronExecucaoRow[]; migrationPendente?: boolean }> {
  const { data, error } = await admin
    .from('cron_execucoes')
    .select(
      'id, tarefa, status, inicio, fim, duracao_ms, resultado, erro, origem, acionado_por, created_at',
    )
    .order('inicio', { ascending: false })
    .limit(Math.min(200, Math.max(1, limite)))

  if (error) {
    if (/does not exist|schema cache|cron_execucoes/i.test(error.message)) {
      return { rows: [], migrationPendente: true }
    }
    throw new Error(error.message)
  }

  return { rows: (data || []) as CronExecucaoRow[] }
}
