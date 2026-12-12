import 'server-only'

/**
 * Helpers de tarefas para ações do chat (mesma lógica das rotas /api/tarefas).
 */

import {
  checklistPronto,
  isTaskCategoria,
  tipoTarefaDaCategoria,
  tituloAutomaticoTarefa,
  type TaskCategoria,
} from '@/lib/tarefas/checklists'
import {
  isTaskPrioridade,
  isTaskStatus,
  normalizeTaskRow,
  type TaskPrioridade,
  type TaskRow,
  type TaskStatus,
} from '@/lib/tasks'
import { sincronizarAssignees } from '@/lib/tarefas-participantes'
import { registrarEventoTarefa } from '@/lib/tarefas-eventos'
import { asDbPatch } from '@/lib/supabase/as-db-patch'
import type { Database, Json } from '@/lib/supabase/database.types'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'
import { listarMembrosAcao, resolverMembro, rotuloMembro } from '@/lib/chat-acoes/app/membros'

type TaskInsert = Database['public']['Tables']['tasks']['Insert']

const TASKS_LIST_COLS =
  'id, office_id, titulo, descricao, criado_por, responsavel_id, status, prioridade, prazo, cliente_id, tipo_peticao, document_id, checklist, tipo_tarefa, categoria, beneficio, created_at, concluida_em, iniciada_em, ocultar_criador, visibilidade'

export type CriarTarefaInput = {
  titulo?: string | null
  descricao?: string | null
  categoria: TaskCategoria
  beneficio?: string | null
  cliente_id?: string | null
  cliente_nome?: string | null
  responsavel_id?: string | null
  responsavel_nome?: string | null
  prioridade?: string | null
  prazo?: string | null
}

export async function criarTarefaChat(
  supabase: ChatAcoesSupabase,
  userId: string,
  officeId: string | null,
  input: CriarTarefaInput,
): Promise<
  | { ok: true; tarefa: TaskRow; responsavelNome: string }
  | { ok: false; codigo: 'validacao' | 'erro'; mensagem: string; candidatos?: { id: string; nome: string }[] }
> {
  if (!isTaskCategoria(input.categoria)) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem: 'Categoria inválida. Use judicial ou administrativo.',
    }
  }

  const membros = await listarMembrosAcao(supabase, userId, officeId)
  let responsavelId = userId
  let responsavelNome = 'você'

  if (input.responsavel_id || input.responsavel_nome) {
    const res = resolverMembro(membros, {
      id: input.responsavel_id,
      nome: input.responsavel_nome,
    })
    if (!res.ok) {
      return {
        ok: false,
        codigo: 'validacao',
        mensagem: res.mensagem,
        candidatos: res.ambigua.map((m) => ({
          id: m.id,
          nome: rotuloMembro(m),
        })),
      }
    }
    responsavelId = res.membro.id
    responsavelNome = rotuloMembro(res.membro)
  } else {
    const eu = membros.find((m) => m.id === userId)
    if (eu) responsavelNome = rotuloMembro(eu)
  }

  let clienteNome = input.cliente_nome?.trim() || null
  const clienteId = input.cliente_id?.trim() || null
  if (clienteId && !clienteNome) {
    const { data: cli } = await supabase
      .from('clients')
      .select('id, name')
      .eq('id', clienteId)
      .maybeSingle()
    if (cli && typeof cli === 'object' && 'name' in cli) {
      clienteNome = String((cli as { name?: string | null }).name || '') || null
    }
  }

  const beneficio = input.beneficio?.trim() || null
  const titulo =
    input.titulo?.trim() ||
    tituloAutomaticoTarefa({
      categoria: input.categoria,
      beneficio,
      clienteNome,
    }) ||
    `Tarefa ${input.categoria}`

  const checklist = checklistPronto(input.categoria, beneficio)
  const tipoTarefa = tipoTarefaDaCategoria(input.categoria)
  const prioridade: TaskPrioridade = isTaskPrioridade(input.prioridade)
    ? input.prioridade
    : 'normal'
  const prazo = input.prazo?.trim().slice(0, 10) || null

  const insert: TaskInsert = {
    office_id: officeId,
    titulo,
    descricao: input.descricao != null ? String(input.descricao) : null,
    criado_por: userId,
    responsavel_id: responsavelId,
    status: 'a_fazer',
    prioridade,
    prazo,
    cliente_id: clienteId,
    tipo_peticao: null,
    checklist: checklist as unknown as Json,
    ocultar_criador: false,
    visibilidade: 'equipe',
    categoria: input.categoria,
    beneficio,
    tipo_tarefa: tipoTarefa,
  }

  const { data, error } = await supabase
    .from('tasks')
    .insert(insert)
    .select('*')
    .maybeSingle()

  if (error || !data) {
    return {
      ok: false,
      codigo: 'erro',
      mensagem: error?.message || 'Falha ao criar a tarefa.',
    }
  }

  const row = data as Record<string, unknown>
  const taskId = String(row.id)
  await sincronizarAssignees(supabase, taskId, [responsavelId])
  await registrarEventoTarefa(supabase, {
    taskId,
    actorId: userId,
    tipo: 'criada',
    mensagem: `Tarefa criada pelo chat (${input.categoria})`,
    payload: { origem: 'chat_acao', categoria: input.categoria },
  })

  const tarefa = normalizeTaskRow({
    ...row,
    responsavel_ids: [responsavelId],
    observador_ids: [],
  })

  return { ok: true, tarefa, responsavelNome }
}

export async function listarTarefasChat(
  supabase: ChatAcoesSupabase,
  userId: string,
  officeId: string | null,
  opts: {
    visao?: 'minhas' | 'equipe'
    status?: string | null
    categoria?: string | null
    responsavel_id?: string | null
    limite?: number
  },
): Promise<TaskRow[]> {
  const limite = Math.min(Math.max(opts.limite ?? 15, 1), 40)
  const visao = opts.visao === 'equipe' ? 'equipe' : 'minhas'

  let query = supabase
    .from('tasks')
    .select(TASKS_LIST_COLS)
    .order('created_at', { ascending: false })
    .limit(limite * 2)

  if (officeId) {
    query = query.eq('office_id', officeId)
  } else {
    query = query.is('office_id', null).or(
      `criado_por.eq.${userId},responsavel_id.eq.${userId}`,
    )
  }

  if (opts.status && isTaskStatus(opts.status)) {
    query = query.eq('status', opts.status)
  }
  if (opts.categoria && isTaskCategoria(opts.categoria)) {
    query = query.eq('categoria', opts.categoria)
  }
  if (opts.responsavel_id) {
    query = query.eq('responsavel_id', opts.responsavel_id)
  }

  const { data, error } = await query
  if (error || !data) return []

  let tarefas = (data as Record<string, unknown>[]).map((r) =>
    normalizeTaskRow({
      ...r,
      responsavel_ids: [String(r.responsavel_id)],
      observador_ids: [],
    }),
  )

  if (visao === 'minhas') {
    tarefas = tarefas.filter(
      (t) =>
        t.responsavel_id === userId ||
        t.responsavel_ids.includes(userId) ||
        t.criado_por === userId,
    )
  }

  return tarefas.slice(0, limite)
}

export async function concluirTarefaChat(
  supabase: ChatAcoesSupabase,
  userId: string,
  taskId: string,
): Promise<
  | {
      ok: true
      tarefa: TaskRow
      statusAnterior: TaskStatus
    }
  | { ok: false; codigo: 'nao_encontrado' | 'erro'; mensagem: string }
> {
  const { data: atual, error } = await supabase
    .from('tasks')
    .select('*')
    .eq('id', taskId)
    .maybeSingle()

  if (error || !atual) {
    return {
      ok: false,
      codigo: 'nao_encontrado',
      mensagem: 'Tarefa não encontrada.',
    }
  }

  const row = atual as Record<string, unknown>
  const statusAnterior = isTaskStatus(row.status) ? row.status : 'a_fazer'
  if (statusAnterior === 'concluida') {
    const tarefa = normalizeTaskRow({
      ...row,
      responsavel_ids: [String(row.responsavel_id)],
      observador_ids: [],
    })
    return { ok: true, tarefa, statusAnterior }
  }

  const agora = new Date().toISOString()
  const patch: Record<string, unknown> = {
    status: 'concluida',
    concluida_em: agora,
  }
  if (!row.iniciada_em) patch.iniciada_em = agora

  const { data: updated, error: updErr } = await supabase
    .from('tasks')
    .update(asDbPatch<'tasks'>(patch))
    .eq('id', taskId)
    .select('*')
    .maybeSingle()

  if (updErr || !updated) {
    return {
      ok: false,
      codigo: 'erro',
      mensagem: updErr?.message || 'Falha ao concluir a tarefa.',
    }
  }

  await registrarEventoTarefa(supabase, {
    taskId,
    actorId: userId,
    tipo: 'concluida',
    mensagem: 'Tarefa concluída pelo chat',
    payload: { origem: 'chat_acao', status_anterior: statusAnterior },
  })

  const tarefa = normalizeTaskRow({
    ...(updated as Record<string, unknown>),
    responsavel_ids: [String((updated as Record<string, unknown>).responsavel_id)],
    observador_ids: [],
  })

  return { ok: true, tarefa, statusAnterior }
}

export async function reabrirTarefaChat(
  supabase: ChatAcoesSupabase,
  userId: string,
  taskId: string,
  statusAnterior: TaskStatus,
): Promise<{ ok: true } | { ok: false; mensagem: string }> {
  const status = statusAnterior === 'concluida' ? 'a_fazer' : statusAnterior
  const { error } = await supabase
    .from('tasks')
    .update(asDbPatch<'tasks'>({ status, concluida_em: null }))
    .eq('id', taskId)

  if (error) return { ok: false, mensagem: error.message }

  await registrarEventoTarefa(supabase, {
    taskId,
    actorId: userId,
    tipo: 'reaberta',
    mensagem: 'Conclusão desfeita pelo chat',
    payload: { origem: 'chat_acao', status },
  })

  return { ok: true }
}
