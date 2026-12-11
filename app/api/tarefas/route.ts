import {
  checklistComGerarPeticao,
  isTaskPrioridade,
  isTaskStatus,
  isTaskTipo,
  normalizeTaskRow,
  parseChecklist,
  type TaskStatus,
  type TaskTipo,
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

function parseIdArray(raw: unknown, fallback: string[]): string[] {
  if (Array.isArray(raw)) {
    return [...new Set(raw.map((x) => String(x || '').trim()).filter(Boolean))]
  }
  if (typeof raw === 'string' && raw.trim()) return [raw.trim()]
  return [...new Set(fallback.filter(Boolean))]
}

/** GET /api/tarefas — lista com filtros e visão minhas|equipe */
export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const perms = await carregarPermissoesUsuario(sessao.supabase, sessao.user.id)
  const url = new URL(req.url)
  const visao = url.searchParams.get('visao') === 'equipe' ? 'equipe' : 'minhas'
  const podeVerTodas = perms.officeId ? usuarioPode(perms, 'view_all_tasks') : false
  const podeAtribuir = perms.officeId ? usuarioPode(perms, 'create_assign_tasks') : false

  if (visao === 'equipe' && !podeVerTodas) {
    return Response.json({ error: 'sem_permissao' }, { status: 403 })
  }

  let query = sessao.supabase.from('tasks').select('*').order('created_at', { ascending: false })

  if (perms.officeId) {
    query = query.eq('office_id', perms.officeId)
  } else {
    // Tarefas pessoais: criadas por mim ou comigo como responsável
    query = query.is('office_id', null).or(
      `criado_por.eq.${sessao.user.id},responsavel_id.eq.${sessao.user.id}`
    )
  }

  if (visao === 'minhas') {
    // Filtramos em memória após carregar assignees (fallback: responsavel_id)
    // Pré-filtro pelo legado + criador para reduzir volume
    if (perms.officeId) {
      query = query.or(
        `responsavel_id.eq.${sessao.user.id},criado_por.eq.${sessao.user.id}`
      )
    }
  }

  const responsavel = url.searchParams.get('responsavel')
  if (responsavel) query = query.eq('responsavel_id', responsavel)

  const cliente = url.searchParams.get('cliente')
  if (cliente) query = query.eq('cliente_id', cliente)

  const status = url.searchParams.get('status')
  if (status && isTaskStatus(status)) query = query.eq('status', status)

  const tipo = url.searchParams.get('tipo')
  if (tipo && isTaskTipo(tipo)) query = query.eq('tipo_tarefa', tipo)

  const prazoAte = url.searchParams.get('prazo_ate')
  if (prazoAte) query = query.lte('prazo', prazoAte)

  const prazoDe = url.searchParams.get('prazo_de')
  if (prazoDe) query = query.gte('prazo', prazoDe)

  const { data, error } = await query
  if (error) {
    console.error('[tarefas GET]', error.message)
    if (error.code === '42P01' || error.message?.includes('does not exist')) {
      return Response.json(
        {
          error: 'migration_pendente',
          tarefas: [],
          permissoes: { podeVerTodas, podeAtribuir, officeId: perms.officeId },
        },
        { status: 200 }
      )
    }
    return Response.json({ error: error.message }, { status: 500 })
  }

  const rows = (data || []) as Record<string, unknown>[]
  const ids = rows.map((r) => String(r.id))
  const { assignees, watchers } = await carregarParticipantes(sessao.supabase, ids)

  let tarefas = rows.map((r) => {
    const id = String(r.id)
    const a = assignees.get(id)
    const w = watchers.get(id)
    return normalizeTaskRow({
      ...r,
      responsavel_ids: a?.length ? a : [String(r.responsavel_id)],
      observador_ids: w || [],
    })
  })

  if (visao === 'minhas') {
    const uid = sessao.user.id
    tarefas = tarefas.filter(
      (t) =>
        t.responsavel_ids.includes(uid) ||
        t.observador_ids.includes(uid) ||
        t.criado_por === uid ||
        t.responsavel_id === uid
    )
  }

  // Filtro por cargo do responsável (join em memória)
  const cargoId = url.searchParams.get('cargo')
  if (cargoId && perms.officeId) {
    const { data: membros } = await sessao.supabase
      .from('office_members')
      .select('lawyer_id, role_id')
      .eq('office_id', perms.officeId)
      .eq('role_id', cargoId)
    const idsCargo = new Set((membros || []).map((m: { lawyer_id: string }) => m.lawyer_id))
    tarefas = tarefas.filter((t) => t.responsavel_ids.some((id) => idsCargo.has(id)))
  }

  // Filtro por responsável também considera assignees
  if (responsavel) {
    tarefas = tarefas.filter(
      (t) => t.responsavel_id === responsavel || t.responsavel_ids.includes(responsavel)
    )
  }

  return Response.json({
    tarefas,
    permissoes: {
      podeVerTodas,
      podeAtribuir,
      officeId: perms.officeId,
      role: perms.role,
    },
  })
}

/** POST /api/tarefas — cria tarefa (pessoal ou de escritório) */
export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const perms = await carregarPermissoesUsuario(sessao.supabase, sessao.user.id)
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return Response.json({ error: 'body_invalido' }, { status: 400 })

  const titulo = String(body.titulo || '').trim()
  if (!titulo) return Response.json({ error: 'titulo_obrigatorio' }, { status: 400 })

  const podeAtribuir = perms.officeId ? usuarioPode(perms, 'create_assign_tasks') : false
  const officeId = perms.officeId || null

  let responsavelIds = parseIdArray(
    body.responsavel_ids ?? body.responsavel_id,
    [sessao.user.id]
  )
  if (!responsavelIds.length) responsavelIds = [sessao.user.id]

  if (!officeId) {
    // Sem escritório: só si mesmo
    responsavelIds = [sessao.user.id]
  } else if (!podeAtribuir) {
    responsavelIds = [sessao.user.id]
  } else {
    // Valida membros do escritório
    const { data: membros } = await sessao.supabase
      .from('office_members')
      .select('lawyer_id')
      .eq('office_id', officeId)
      .in('lawyer_id', responsavelIds)
    const ok = new Set((membros || []).map((m: { lawyer_id: string }) => m.lawyer_id))
    // Fallback lawyers.office_id
    const faltando = responsavelIds.filter((id) => !ok.has(id))
    if (faltando.length) {
      const { data: laws } = await sessao.supabase
        .from('lawyers')
        .select('id')
        .eq('office_id', officeId)
        .in('id', faltando)
      for (const l of laws || []) ok.add((l as { id: string }).id)
    }
    for (const id of responsavelIds) {
      if (id === sessao.user.id) continue
      if (!ok.has(id)) {
        return Response.json({ error: 'responsavel_fora_escritorio' }, { status: 400 })
      }
    }
  }

  let observadorIds = officeId && podeAtribuir
    ? parseIdArray(body.observador_ids, [])
    : []
  // Observador não pode ser também o único foco — remove overlap opcionalmente
  observadorIds = observadorIds.filter((id) => !responsavelIds.includes(id))

  if (responsavelIds.some((id) => id !== sessao.user.id) && !podeAtribuir) {
    return Response.json({ error: 'sem_permissao_atribuir' }, { status: 403 })
  }

  const status: TaskStatus = isTaskStatus(body.status) ? body.status : 'a_fazer'
  const prioridade = isTaskPrioridade(body.prioridade) ? body.prioridade : 'normal'
  const tipoTarefa: TaskTipo = isTaskTipo(body.tipo_tarefa) ? body.tipo_tarefa : 'outro'
  const tipoPeticao =
    tipoTarefa === 'peticao' && body.tipo_peticao
      ? String(body.tipo_peticao).trim() || null
      : null
  const clienteId = body.cliente_id ? String(body.cliente_id) : null

  let checklist = parseChecklist(body.checklist)
  checklist = checklistComGerarPeticao(
    checklist,
    Boolean(tipoTarefa === 'peticao' && tipoPeticao && clienteId)
  )

  const prazo =
    body.prazo && String(body.prazo).trim()
      ? String(body.prazo).slice(0, 10)
      : null

  const responsavelPrincipal = responsavelIds[0]

  const insert: Record<string, unknown> = {
    office_id: officeId,
    titulo,
    descricao: body.descricao != null ? String(body.descricao) : null,
    criado_por: sessao.user.id,
    responsavel_id: responsavelPrincipal,
    status,
    prioridade,
    prazo,
    cliente_id: clienteId,
    tipo_peticao: tipoPeticao,
    checklist,
  }

  // tipo_tarefa pode não existir se migration pendente
  insert.tipo_tarefa = tipoTarefa

  let { data, error } = await sessao.supabase
    .from('tasks')
    .insert(insert)
    .select('*')
    .maybeSingle()

  if (error && error.message?.includes('tipo_tarefa')) {
    delete insert.tipo_tarefa
    const retry = await sessao.supabase.from('tasks').insert(insert).select('*').maybeSingle()
    data = retry.data
    error = retry.error
  }

  if (error) {
    console.error('[tarefas POST]', error.message)
    return Response.json({ error: error.message }, { status: 500 })
  }

  const tarefaBase = normalizeTaskRow(data as Record<string, unknown>)

  await sincronizarAssignees(sessao.supabase, tarefaBase.id, responsavelIds)
  await sincronizarWatchers(sessao.supabase, tarefaBase.id, observadorIds)

  const tarefa = normalizeTaskRow({
    ...(data as Record<string, unknown>),
    responsavel_ids: responsavelIds,
    observador_ids: observadorIds,
    tipo_tarefa: tipoTarefa,
  })

  const destinatarios = [...new Set([...responsavelIds, ...observadorIds])]
  await notificarParticipantes(sessao.supabase, {
    lawyerIds: destinatarios,
    excluirId: sessao.user.id,
    titulo,
    taskId: tarefa.id,
    prefixo: 'Tarefa atribuída a você',
    tipo: 'task_assigned',
    atorId: sessao.user.id,
    officeId: perms.officeId,
  })

  return Response.json({ tarefa }, { status: 201 })
}
