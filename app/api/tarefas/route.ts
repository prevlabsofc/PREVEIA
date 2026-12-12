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
  isTaskCategoria,
  tipoTarefaDaCategoria,
  type TaskCategoria,
} from '@/lib/tarefas/checklists'
import {
  carregarParticipantes,
  notificarParticipantes,
  sincronizarAssignees,
  sincronizarWatchers,
} from '@/lib/tarefas-participantes'
import { registrarEventoTarefa } from '@/lib/tarefas-eventos'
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

function officeFromReq(req: Request, body?: Record<string, unknown> | null): string | null {
  const url = new URL(req.url)
  const fromQuery = url.searchParams.get('office_id')
  if (fromQuery?.trim()) return fromQuery.trim()
  const header = req.headers.get('x-office-id')
  if (header?.trim()) return header.trim()
  if (body?.office_id) return String(body.office_id).trim() || null
  return null
}

/** Oculta criador para quem não é criador/CEO. */
function mascararCriador(
  tarefa: ReturnType<typeof normalizeTaskRow>,
  viewerId: string,
  isDono: boolean
) {
  if (!tarefa.ocultar_criador) return tarefa
  if (tarefa.criado_por === viewerId || isDono) return tarefa
  return {
    ...tarefa,
    // mantém criado_por no objeto server-side para lógica; UI usa flag
  }
}

/** GET /api/tarefas — lista com filtros e visão minhas|equipe */
export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const url = new URL(req.url)
  const officeIdsParam = (url.searchParams.get('office_ids') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const officeOverride = officeFromReq(req) || officeIdsParam[0] || null
  const perms = await carregarPermissoesUsuario(
    sessao.supabase,
    sessao.user.id,
    officeOverride
  )
  const visao = url.searchParams.get('visao') === 'equipe' ? 'equipe' : 'minhas'
  let podeVerTodas = perms.officeId ? usuarioPode(perms, 'view_all_tasks') : false
  let podeAtribuir = perms.officeId ? usuarioPode(perms, 'create_assign_tasks') : false

  // Escopo multi: se passar vários office_ids, unifica permissões (OR)
  const multiIds = officeIdsParam.length > 1 ? officeIdsParam : null
  if (multiIds) {
    for (const oid of multiIds) {
      const p = await carregarPermissoesUsuario(sessao.supabase, sessao.user.id, oid)
      if (usuarioPode(p, 'view_all_tasks')) podeVerTodas = true
      if (usuarioPode(p, 'create_assign_tasks')) podeAtribuir = true
    }
  }

  // Membros do escritório veem tarefas da equipe (RLS respeita privadas).
  // view_all_tasks continua como flag de UI; não bloqueia mais a visão equipe.
  if (visao === 'equipe' && !perms.officeId) {
    return Response.json({ error: 'sem_permissao' }, { status: 403 })
  }
  if (visao === 'equipe' && perms.officeId) {
    podeVerTodas = true
  }

  const TASKS_LIST_COLS =
    'id, office_id, titulo, descricao, criado_por, responsavel_id, status, prioridade, prazo, cliente_id, tipo_peticao, document_id, checklist, tipo_tarefa, categoria, beneficio, created_at, concluida_em, iniciada_em, ocultar_criador, visibilidade'

  let query = sessao.supabase
    .from('tasks')
    .select(TASKS_LIST_COLS)
    .order('created_at', { ascending: false })
    .limit(200)

  if (multiIds) {
    query = query.in('office_id', multiIds)
  } else if (perms.officeId) {
    query = query.eq('office_id', perms.officeId)
  } else {
    query = query.is('office_id', null).or(
      `criado_por.eq.${sessao.user.id},responsavel_id.eq.${sessao.user.id}`
    )
  }

  if (visao === 'minhas') {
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
          permissoes: {
            podeVerTodas,
            podeAtribuir,
            officeId: perms.officeId,
            isDono: perms.isDono,
            roleNome: perms.isOwner
              ? 'CEO / Dono'
              : perms.role?.nome &&
                  perms.role.nome.toLowerCase() !== 'ceo / dono' &&
                  perms.role.nome.toLowerCase() !== 'dono'
                ? perms.role.nome
                : null,
            roleCor: perms.isOwner
              ? '#D9A21B'
              : perms.role?.cor || null,
            isOwner: perms.isOwner,
          },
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

  // Privadas: só criador/responsável (API reforça RLS)
  if (visao === 'equipe') {
    const uid = sessao.user.id
    tarefas = tarefas.filter((t) => {
      if (t.visibilidade !== 'responsavel') return true
      return (
        t.criado_por === uid ||
        t.responsavel_id === uid ||
        t.responsavel_ids.includes(uid)
      )
    })
  }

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

  if (responsavel) {
    tarefas = tarefas.filter(
      (t) => t.responsavel_id === responsavel || t.responsavel_ids.includes(responsavel)
    )
  }

  tarefas = tarefas.map((t) => mascararCriador(t, sessao.user.id, perms.isDono))

  return Response.json({
    tarefas,
    permissoes: {
      podeVerTodas,
      podeAtribuir,
      officeId: perms.officeId,
      isDono: perms.isDono,
      role: perms.role,
      roleNome: perms.isOwner
        ? 'CEO / Dono'
        : perms.role?.nome &&
            perms.role.nome.toLowerCase() !== 'ceo / dono' &&
            perms.role.nome.toLowerCase() !== 'dono'
          ? perms.role.nome
          : null,
      roleCor: perms.isOwner ? '#D9A21B' : perms.role?.cor || null,
      isOwner: perms.isOwner,
    },
  })
}

/** POST /api/tarefas — cria tarefa (pessoal ou de escritório) */
export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return Response.json({ error: 'body_invalido' }, { status: 400 })

  const officeOverride = officeFromReq(req, body)
  const perms = await carregarPermissoesUsuario(
    sessao.supabase,
    sessao.user.id,
    officeOverride
  )

  const titulo = String(body.titulo || '').trim()
  if (!titulo) return Response.json({ error: 'titulo_obrigatorio' }, { status: 400 })

  const categoria: TaskCategoria | null = isTaskCategoria(body.categoria)
    ? body.categoria
    : null
  const beneficio =
    body.beneficio != null && String(body.beneficio).trim()
      ? String(body.beneficio).trim()
      : null

  // Qualquer membro do escritório pode criar e atribuir a colegas do mesmo office.
  const podeAtribuir = Boolean(perms.officeId)
  const officeId = perms.officeId || null

  let responsavelIds = parseIdArray(
    body.responsavel_ids ?? body.responsavel_id,
    [sessao.user.id]
  )
  if (!responsavelIds.length) responsavelIds = [sessao.user.id]

  if (!officeId) {
    responsavelIds = [sessao.user.id]
  } else {
    // Aceita membros do escritório e filiais (parent_office_id)
    const { data: filiais } = await sessao.supabase
      .from('offices')
      .select('id')
      .eq('parent_office_id', officeId)
    const officeScope = [
      officeId,
      ...((filiais || []).map((f: { id: string }) => f.id) as string[]),
    ]
    const { data: membros } = await sessao.supabase
      .from('office_members')
      .select('lawyer_id')
      .in('office_id', officeScope)
      .in('lawyer_id', responsavelIds)
    const ok = new Set((membros || []).map((m: { lawyer_id: string }) => m.lawyer_id))
    const faltando = responsavelIds.filter((id) => !ok.has(id))
    if (faltando.length) {
      const { data: laws } = await sessao.supabase
        .from('lawyers')
        .select('id')
        .in('office_id', officeScope)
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

  let observadorIds = officeId ? parseIdArray(body.observador_ids, []) : []
  observadorIds = observadorIds.filter((id) => !responsavelIds.includes(id))

  const status: TaskStatus = isTaskStatus(body.status) ? body.status : 'a_fazer'
  const prioridade = isTaskPrioridade(body.prioridade) ? body.prioridade : 'normal'
  let tipoTarefa: TaskTipo = isTaskTipo(body.tipo_tarefa) ? body.tipo_tarefa : 'outro'
  if (categoria) {
    tipoTarefa = tipoTarefaDaCategoria(categoria)
  }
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

  // Tarefa sempre visível para a equipe (UI de privacidade removida).
  const ocultarCriador = false
  const visibilidade = 'equipe' as const

  const responsavelPrincipal = responsavelIds[0]
  const agora = new Date().toISOString()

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
    ocultar_criador: ocultarCriador,
    visibilidade,
    categoria,
    beneficio,
  }

  if (status === 'em_andamento') {
    insert.iniciada_em = agora
  }
  if (status === 'concluida') {
    insert.iniciada_em = agora
    insert.concluida_em = agora
  }

  insert.tipo_tarefa = tipoTarefa

  let { data, error } = await sessao.supabase
    .from('tasks')
    .insert(insert)
    .select('*')
    .maybeSingle()

  if (
    error &&
    (error.message?.includes('tipo_tarefa') ||
      error.message?.includes('ocultar_criador') ||
      error.message?.includes('visibilidade') ||
      error.message?.includes('iniciada_em') ||
      error.message?.includes('categoria') ||
      error.message?.includes('beneficio'))
  ) {
    delete insert.tipo_tarefa
    delete insert.ocultar_criador
    delete insert.visibilidade
    delete insert.iniciada_em
    delete insert.categoria
    delete insert.beneficio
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

  await registrarEventoTarefa(sessao.supabase, {
    taskId: tarefa.id,
    actorId: sessao.user.id,
    tipo: 'criada',
    mensagem: ocultarCriador ? 'Tarefa criada' : 'Tarefa criada',
    payload: { ocultar_criador: ocultarCriador, visibilidade },
  })

  const destinatarios = [...new Set([...responsavelIds, ...observadorIds])]
  await notificarParticipantes(sessao.supabase, {
    lawyerIds: destinatarios,
    excluirId: sessao.user.id,
    titulo,
    taskId: tarefa.id,
    prefixo: ocultarCriador ? 'Nova tarefa atribuída anonimamente' : 'Tarefa atribuída a você',
    tipo: 'task_assigned',
    atorId: ocultarCriador ? null : sessao.user.id,
    officeId: perms.officeId,
  })

  return Response.json({ tarefa }, { status: 201 })
}
