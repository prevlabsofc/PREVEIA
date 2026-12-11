import {
  checklistComGerarPeticao,
  isTaskPrioridade,
  isTaskStatus,
  normalizeTaskRow,
  parseChecklist,
  type TaskStatus,
} from '@/lib/tasks'
import { carregarPermissoesUsuario, usuarioPode } from '@/lib/permissions/office-roles'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function notificarResponsavel(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  opts: {
    responsavelId: string
    titulo: string
    criadorNome: string | null
    taskId: string
  }
) {
  if (!opts.responsavelId) return
  const tituloNotif = `Nova tarefa: ${opts.titulo}`
  const { error } = await supabase.from('notifications').insert({
    lawyer_id: opts.responsavelId,
    title: tituloNotif,
    type: 'info',
    link: `/tarefas?task=${opts.taskId}`,
    status: 'done',
    progress: 100,
    read: false,
  })
  if (error) {
    // Coluna read pode não existir ainda
    await supabase.from('notifications').insert({
      lawyer_id: opts.responsavelId,
      title: tituloNotif,
      type: 'info',
      link: `/tarefas?task=${opts.taskId}`,
      status: 'done',
      progress: 100,
    })
  }
}

/** GET /api/tarefas — lista com filtros e visão minhas|equipe */
export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const perms = await carregarPermissoesUsuario(sessao.supabase, sessao.user.id)
  if (!perms.officeId) {
    return Response.json({ error: 'sem_escritorio', tarefas: [], permissoes: {} }, { status: 200 })
  }

  const url = new URL(req.url)
  const visao = url.searchParams.get('visao') === 'equipe' ? 'equipe' : 'minhas'
  const podeVerTodas = usuarioPode(perms, 'view_all_tasks')
  const podeAtribuir = usuarioPode(perms, 'create_assign_tasks')

  if (visao === 'equipe' && !podeVerTodas) {
    return Response.json({ error: 'sem_permissao' }, { status: 403 })
  }

  let query = sessao.supabase
    .from('tasks')
    .select('*')
    .eq('office_id', perms.officeId)
    .order('created_at', { ascending: false })

  if (visao === 'minhas') {
    query = query.eq('responsavel_id', sessao.user.id)
  }

  const responsavel = url.searchParams.get('responsavel')
  if (responsavel) query = query.eq('responsavel_id', responsavel)

  const cliente = url.searchParams.get('cliente')
  if (cliente) query = query.eq('cliente_id', cliente)

  const status = url.searchParams.get('status')
  if (status && isTaskStatus(status)) query = query.eq('status', status)

  const prazoAte = url.searchParams.get('prazo_ate')
  if (prazoAte) query = query.lte('prazo', prazoAte)

  const prazoDe = url.searchParams.get('prazo_de')
  if (prazoDe) query = query.gte('prazo', prazoDe)

  const { data, error } = await query
  if (error) {
    console.error('[tarefas GET]', error.message)
    if (error.code === '42P01' || error.message?.includes('does not exist')) {
      return Response.json(
        { error: 'migration_pendente', tarefas: [], permissoes: { podeVerTodas, podeAtribuir } },
        { status: 200 }
      )
    }
    return Response.json({ error: error.message }, { status: 500 })
  }

  let tarefas = (data || []).map((r) => normalizeTaskRow(r as Record<string, unknown>))

  // Filtro por cargo do responsável (join em memória — lista pequena por escritório)
  const cargoId = url.searchParams.get('cargo')
  if (cargoId) {
    const { data: membros } = await sessao.supabase
      .from('office_members')
      .select('lawyer_id, role_id')
      .eq('office_id', perms.officeId)
      .eq('role_id', cargoId)
    const ids = new Set((membros || []).map((m: { lawyer_id: string }) => m.lawyer_id))
    tarefas = tarefas.filter((t) => ids.has(t.responsavel_id))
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

/** POST /api/tarefas — cria tarefa */
export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const perms = await carregarPermissoesUsuario(sessao.supabase, sessao.user.id)
  if (!perms.officeId) {
    return Response.json({ error: 'sem_escritorio' }, { status: 400 })
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return Response.json({ error: 'body_invalido' }, { status: 400 })

  const titulo = String(body.titulo || '').trim()
  if (!titulo) return Response.json({ error: 'titulo_obrigatorio' }, { status: 400 })

  const podeAtribuir = usuarioPode(perms, 'create_assign_tasks')
  let responsavelId = String(body.responsavel_id || sessao.user.id)
  if (responsavelId !== sessao.user.id && !podeAtribuir) {
    return Response.json({ error: 'sem_permissao_atribuir' }, { status: 403 })
  }

  // Responsável deve ser do mesmo escritório
  const { data: membro } = await sessao.supabase
    .from('office_members')
    .select('lawyer_id')
    .eq('office_id', perms.officeId)
    .eq('lawyer_id', responsavelId)
    .maybeSingle()

  if (!membro) {
    // Fallback: lawyers.office_id (bases sem office_members completo)
    const { data: law } = await sessao.supabase
      .from('lawyers')
      .select('id')
      .eq('id', responsavelId)
      .eq('office_id', perms.officeId)
      .maybeSingle()
    if (!law) {
      if (responsavelId === sessao.user.id) {
        // ok — criador no próprio escritório
      } else {
        return Response.json({ error: 'responsavel_fora_escritorio' }, { status: 400 })
      }
    }
  }

  const status: TaskStatus =
    isTaskStatus(body.status) ? body.status : 'a_fazer'
  const prioridade = isTaskPrioridade(body.prioridade) ? body.prioridade : 'normal'
  const tipoPeticao = body.tipo_peticao ? String(body.tipo_peticao).trim() || null : null
  const clienteId = body.cliente_id ? String(body.cliente_id) : null

  let checklist = parseChecklist(body.checklist)
  checklist = checklistComGerarPeticao(checklist, Boolean(tipoPeticao && clienteId))

  const prazo =
    body.prazo && String(body.prazo).trim()
      ? String(body.prazo).slice(0, 10)
      : null

  const insert = {
    office_id: perms.officeId,
    titulo,
    descricao: body.descricao != null ? String(body.descricao) : null,
    criado_por: sessao.user.id,
    responsavel_id: responsavelId,
    status,
    prioridade,
    prazo,
    cliente_id: clienteId,
    tipo_peticao: tipoPeticao,
    checklist,
  }

  const { data, error } = await sessao.supabase
    .from('tasks')
    .insert(insert)
    .select('*')
    .maybeSingle()

  if (error) {
    console.error('[tarefas POST]', error.message)
    return Response.json({ error: error.message }, { status: 500 })
  }

  const tarefa = normalizeTaskRow(data as Record<string, unknown>)

  // Notifica responsável se for outra pessoa
  if (responsavelId !== sessao.user.id) {
    const { data: me } = await sessao.supabase
      .from('lawyers')
      .select('name')
      .eq('id', sessao.user.id)
      .maybeSingle()
    await notificarResponsavel(sessao.supabase, {
      responsavelId,
      titulo,
      criadorNome: (me?.name as string) || null,
      taskId: tarefa.id,
    })
  }

  return Response.json({ tarefa }, { status: 201 })
}
