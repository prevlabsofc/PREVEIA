import {
  isTaskPrioridade,
  isTaskStatus,
  isTaskTipo,
  normalizeTaskRow,
  parseChecklist,
} from '@/lib/tasks'
import {
  carregarParticipantes,
  notificarParticipantes,
  sincronizarAssignees,
  sincronizarWatchers,
} from '@/lib/tarefas-participantes'
import { carregarPermissoesUsuario, usuarioPode } from '@/lib/permissions/office-roles'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function parseIdArray(raw: unknown): string[] | null {
  if (raw === undefined) return null
  if (Array.isArray(raw)) {
    return [...new Set(raw.map((x) => String(x || '').trim()).filter(Boolean))]
  }
  if (typeof raw === 'string' && raw.trim()) return [raw.trim()]
  return []
}

async function enrichTask(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  row: Record<string, unknown>
) {
  const { assignees, watchers } = await carregarParticipantes(supabase, [String(row.id)])
  const id = String(row.id)
  return normalizeTaskRow({
    ...row,
    responsavel_ids: assignees.get(id)?.length
      ? assignees.get(id)
      : [String(row.responsavel_id)],
    observador_ids: watchers.get(id) || [],
  })
}

export async function PATCH(req: Request, ctx: RouteContext<'/api/tarefas/[id]'>) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  if (!id) return Response.json({ error: 'id_obrigatorio' }, { status: 400 })

  const perms = await carregarPermissoesUsuario(sessao.supabase, sessao.user.id)

  let fetchQ = sessao.supabase.from('tasks').select('*').eq('id', id)
  if (perms.officeId) {
    fetchQ = fetchQ.or(`office_id.eq.${perms.officeId},office_id.is.null`)
  } else {
    fetchQ = fetchQ.is('office_id', null)
  }

  const { data: atual, error: fetchErr } = await fetchQ.maybeSingle()

  if (fetchErr || !atual) {
    return Response.json({ error: 'nao_encontrada' }, { status: 404 })
  }

  // Pessoal: só criador/responsável
  if (!atual.office_id && atual.criado_por !== sessao.user.id && atual.responsavel_id !== sessao.user.id) {
    const { data: asg } = await sessao.supabase
      .from('task_assignees')
      .select('lawyer_id')
      .eq('task_id', id)
      .eq('lawyer_id', sessao.user.id)
      .maybeSingle()
    if (!asg) return Response.json({ error: 'sem_permissao' }, { status: 403 })
  }

  const podeAtribuir = perms.officeId ? usuarioPode(perms, 'create_assign_tasks') : false
  const souResponsavel = atual.responsavel_id === sessao.user.id
  const souCriador = atual.criado_por === sessao.user.id
  if (!souResponsavel && !souCriador && !podeAtribuir) {
    const { data: asg } = await sessao.supabase
      .from('task_assignees')
      .select('lawyer_id')
      .eq('task_id', id)
      .eq('lawyer_id', sessao.user.id)
      .maybeSingle()
    if (!asg) return Response.json({ error: 'sem_permissao' }, { status: 403 })
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return Response.json({ error: 'body_invalido' }, { status: 400 })

  const patch: Record<string, unknown> = {}

  if (typeof body.titulo === 'string') {
    const t = body.titulo.trim()
    if (!t) return Response.json({ error: 'titulo_obrigatorio' }, { status: 400 })
    patch.titulo = t
  }
  if (body.descricao !== undefined) {
    patch.descricao = body.descricao == null ? null : String(body.descricao)
  }
  if (body.status !== undefined) {
    if (!isTaskStatus(body.status)) {
      return Response.json({ error: 'status_invalido' }, { status: 400 })
    }
    patch.status = body.status
    if (body.status === 'concluida') {
      patch.concluida_em = atual.concluida_em || new Date().toISOString()
    } else if (atual.status === 'concluida') {
      patch.concluida_em = null
    }
  }
  if (body.prioridade !== undefined) {
    if (!isTaskPrioridade(body.prioridade)) {
      return Response.json({ error: 'prioridade_invalida' }, { status: 400 })
    }
    patch.prioridade = body.prioridade
  }
  if (body.prazo !== undefined) {
    patch.prazo = body.prazo ? String(body.prazo).slice(0, 10) : null
  }
  if (body.cliente_id !== undefined) {
    patch.cliente_id = body.cliente_id ? String(body.cliente_id) : null
  }
  if (body.tipo_tarefa !== undefined) {
    if (!isTaskTipo(body.tipo_tarefa)) {
      return Response.json({ error: 'tipo_invalido' }, { status: 400 })
    }
    patch.tipo_tarefa = body.tipo_tarefa
    if (body.tipo_tarefa !== 'peticao') {
      patch.tipo_peticao = null
    }
  }
  if (body.tipo_peticao !== undefined) {
    const tipoAtual = String(patch.tipo_tarefa || atual.tipo_tarefa || 'outro')
    if (tipoAtual === 'peticao') {
      patch.tipo_peticao = body.tipo_peticao ? String(body.tipo_peticao).trim() || null : null
    } else {
      patch.tipo_peticao = null
    }
  }
  if (body.checklist !== undefined) {
    patch.checklist = parseChecklist(body.checklist)
  }
  if (body.document_id !== undefined) {
    patch.document_id = body.document_id ? String(body.document_id) : null
  }

  const novosResponsaveis = parseIdArray(
    body.responsavel_ids !== undefined ? body.responsavel_ids : body.responsavel_id
  )
  const novosObservadores = parseIdArray(body.observador_ids)

  if (novosResponsaveis !== null) {
    if (!novosResponsaveis.length) {
      return Response.json({ error: 'sem_responsavel' }, { status: 400 })
    }
    const mudou =
      novosResponsaveis[0] !== atual.responsavel_id ||
      body.responsavel_ids !== undefined
    if (mudou && !podeAtribuir && !novosResponsaveis.every((x) => x === sessao.user.id)) {
      return Response.json({ error: 'sem_permissao_atribuir' }, { status: 403 })
    }
    if (!perms.officeId) {
      // pessoal: só eu
      patch.responsavel_id = sessao.user.id
    } else {
      patch.responsavel_id = novosResponsaveis[0]
    }
  }

  if (Object.keys(patch).length === 0 && novosResponsaveis === null && novosObservadores === null) {
    return Response.json({ tarefa: await enrichTask(sessao.supabase, atual as Record<string, unknown>) })
  }

  let data = atual
  if (Object.keys(patch).length > 0) {
    const upd = await sessao.supabase
      .from('tasks')
      .update(patch)
      .eq('id', id)
      .select('*')
      .maybeSingle()
    if (upd.error) {
      console.error('[tarefas PATCH]', upd.error.message)
      return Response.json({ error: upd.error.message }, { status: 500 })
    }
    data = upd.data || atual
  }

  if (novosResponsaveis !== null) {
    const ids = !perms.officeId ? [sessao.user.id] : podeAtribuir ? novosResponsaveis : [sessao.user.id]
    await sincronizarAssignees(sessao.supabase, id, ids)
    const novos = ids.filter((x) => x !== sessao.user.id && x !== atual.responsavel_id)
    if (novos.length) {
      await notificarParticipantes(sessao.supabase, {
        lawyerIds: novos,
        excluirId: sessao.user.id,
        titulo: String(data?.titulo || atual.titulo),
        taskId: id,
        prefixo: 'Tarefa atribuída a você',
        tipo: 'task_assigned',
        atorId: sessao.user.id,
        officeId: perms.officeId,
      })
    }
  }

  if (novosObservadores !== null && (podeAtribuir || souCriador)) {
    const ids = !perms.officeId ? [] : novosObservadores
    await sincronizarWatchers(sessao.supabase, id, ids)
    if (ids.length) {
      await notificarParticipantes(sessao.supabase, {
        lawyerIds: ids,
        excluirId: sessao.user.id,
        titulo: String(data?.titulo || atual.titulo),
        taskId: id,
        prefixo: 'Você passou a acompanhar',
        tipo: 'task_assigned',
        atorId: sessao.user.id,
        officeId: perms.officeId,
      })
    }
  }

  // Tarefa concluída → avisar observadores (e criador, se diferente)
  if (
    patch.status === 'concluida' &&
    atual.status !== 'concluida'
  ) {
    const { watchers, assignees } = await carregarParticipantes(sessao.supabase, [id])
    const destinatarios = [
      ...(watchers.get(id) || []),
      String(atual.criado_por || ''),
    ].filter((x) => x && x !== sessao.user.id)
    // Observadores + criador; responsáveis que só concluíram não precisam do aviso
    const assigneesSet = new Set(assignees.get(id) || [])
    const alvos = destinatarios.filter((x) => !assigneesSet.has(x) || x === atual.criado_por)
    if (alvos.length) {
      await notificarParticipantes(sessao.supabase, {
        lawyerIds: alvos,
        excluirId: sessao.user.id,
        titulo: String(data?.titulo || atual.titulo),
        taskId: id,
        prefixo: 'Tarefa concluída',
        tipo: 'task_done',
        atorId: sessao.user.id,
        officeId: perms.officeId,
        corpo: 'Uma tarefa que você acompanha foi concluída',
      })
    }
  }

  return Response.json({
    tarefa: await enrichTask(sessao.supabase, data as Record<string, unknown>),
  })
}

export async function DELETE(req: Request, ctx: RouteContext<'/api/tarefas/[id]'>) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const perms = await carregarPermissoesUsuario(sessao.supabase, sessao.user.id)

  let fetchQ = sessao.supabase.from('tasks').select('id, criado_por, office_id').eq('id', id)
  if (perms.officeId) {
    fetchQ = fetchQ.or(`office_id.eq.${perms.officeId},office_id.is.null`)
  } else {
    fetchQ = fetchQ.is('office_id', null)
  }

  const { data: atual } = await fetchQ.maybeSingle()

  if (!atual) return Response.json({ error: 'nao_encontrada' }, { status: 404 })

  const podeAtribuir = perms.officeId ? usuarioPode(perms, 'create_assign_tasks') : false
  if (atual.criado_por !== sessao.user.id && !podeAtribuir) {
    return Response.json({ error: 'sem_permissao' }, { status: 403 })
  }

  const { error } = await sessao.supabase.from('tasks').delete().eq('id', id)
  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ ok: true })
}
