/**
 * Histórico de atividades e helpers de status/horários das tarefas.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  STATUS_ROTULO,
  formatarDuracao,
  type TaskStatus,
} from '@/lib/tasks'

type Db = SupabaseClient

export async function registrarEventoTarefa(
  db: Db,
  opts: {
    taskId: string
    actorId: string | null
    tipo: string
    mensagem?: string | null
    payload?: Record<string, unknown>
  }
): Promise<void> {
  const { error } = await db.from('task_events').insert({
    task_id: opts.taskId,
    actor_id: opts.actorId,
    tipo: opts.tipo,
    mensagem: opts.mensagem || null,
    payload: opts.payload || {},
  })
  if (error && !error.message?.includes('does not exist')) {
    console.warn('[task_events]', error.message)
  }
}

export async function nomeLawyer(
  db: Db,
  id: string | null | undefined
): Promise<string | null> {
  if (!id) return null
  const { data } = await db.from('lawyers').select('name').eq('id', id).maybeSingle()
  return (data?.name as string) || null
}

/** Calcula patch de horários + mensagens de evento ao mudar status. */
export async function patchStatusComHorarios(
  db: Db,
  atual: {
    status: string
    iniciada_em?: string | null
    concluida_em?: string | null
  },
  novoStatus: TaskStatus,
  actorId: string
): Promise<{
  patch: Record<string, unknown>
  eventos: { tipo: string; mensagem: string; payload?: Record<string, unknown> }[]
}> {
  const patch: Record<string, unknown> = { status: novoStatus }
  const eventos: { tipo: string; mensagem: string; payload?: Record<string, unknown> }[] = []
  const agora = new Date().toISOString()
  const ator = (await nomeLawyer(db, actorId)) || 'Alguém'

  if (novoStatus === 'em_andamento') {
    if (!atual.iniciada_em) {
      patch.iniciada_em = agora
    }
    if (atual.status === 'concluida') {
      patch.concluida_em = null
      eventos.push({
        tipo: 'reaberta',
        mensagem: `${ator} reabriu a tarefa (voltou para Em andamento)`,
        payload: { de: atual.status, para: novoStatus },
      })
    } else if (atual.status !== 'em_andamento') {
      const quando = new Date(agora).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
      eventos.push({
        tipo: 'iniciada',
        mensagem: `Iniciada em ${quando.replace(',', ' às')} por ${ator}`,
        payload: { de: atual.status, para: novoStatus },
      })
    }
  } else if (novoStatus === 'concluida') {
    if (!atual.iniciada_em) {
      patch.iniciada_em = atual.iniciada_em || agora
    }
    patch.concluida_em = atual.concluida_em || agora
    const inicio = String(patch.iniciada_em || atual.iniciada_em || agora)
    const fim = String(patch.concluida_em)
    const dur = formatarDuracao(inicio, fim)
    const quando = new Date(fim).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
    eventos.push({
      tipo: 'concluida',
      mensagem: dur
        ? `Concluída em ${quando.replace(',', ' às')} · levou ${dur}`
        : `Concluída em ${quando.replace(',', ' às')}`,
      payload: { de: atual.status, para: novoStatus, duracao: dur },
    })
  } else if (novoStatus === 'a_fazer') {
    if (atual.status === 'concluida') {
      patch.concluida_em = null
      eventos.push({
        tipo: 'reaberta',
        mensagem: `${ator} reabriu a tarefa (voltou para A fazer)`,
        payload: { de: atual.status, para: novoStatus },
      })
    } else if (atual.status !== 'a_fazer') {
      eventos.push({
        tipo: 'status',
        mensagem: `${ator} moveu para ${STATUS_ROTULO[novoStatus]}`,
        payload: { de: atual.status, para: novoStatus },
      })
    }
  }

  return { patch, eventos }
}

export function extrairMentions(
  texto: string,
  membros: { id: string; name: string | null }[]
): string[] {
  const lower = texto.toLowerCase()
  const ids = new Set<string>()
  for (const m of membros) {
    const nome = (m.name || '').trim()
    if (!nome) continue
    const tag = `@${nome}`.toLowerCase()
    if (lower.includes(tag)) ids.add(m.id)
    // também @primeiroNome
    const first = nome.split(/\s+/)[0]
    if (first && lower.includes(`@${first.toLowerCase()}`)) ids.add(m.id)
  }
  // UUIDs explícitos @{uuid}
  const uuidRe = /@([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi
  let match: RegExpExecArray | null
  while ((match = uuidRe.exec(texto))) {
    ids.add(match[1])
  }
  return [...ids]
}
