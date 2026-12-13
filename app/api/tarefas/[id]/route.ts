import { asDbPatch } from '@/lib/supabase/as-db-patch'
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
import {
  nomeLawyer,
  patchStatusComHorarios,
  registrarEventoTarefa,
} from '@/lib/tarefas-eventos'
import { carregarPermissoesUsuario, usuarioPode } from '@/lib/permissions/office-roles'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import {
  escapePostgrestOrEq,
  montarOr,
} from '@/lib/seguranca/postgrest-escape'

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

function officeFromReq(req: Request, body?: Record<string, unknown> | null): string | null {
  const url = new URL(req.url)
  const fromQuery = url.searchParams.get('office_id')
  if (fromQuery?.trim()) return fromQuery.trim()
  const header = req.headers.get('x-office-id')
  if (header?.trim()) return header.trim()
  if (body?.office_id) return String(body.office_id).trim() || null
  return null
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

export async function GET(req: Request, ctx: RouteContext<'/api/tarefas/[id]'>) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const officeOverride = officeFromReq(req)
  const perms = await carregarPermissoesUsuario(
    sessao.supabase,
    sessao.user.id,
    officeOverride
  )

  const { data: atual, error } = await sessao.supabase
    .from('tasks')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (error || !atual) return Response.json({ error: 'nao_encontrada' }, { status: 404 })

  const tarefa = await enrichTask(sessao.supabase, atual as Record<string, unknown>)

  const [{ data: events }, { data: comments }] = await Promise.all([
    sessao.supabase
      .from('task_events')
      .select('id, task_id, actor_id, tipo, mensagem, payload, created_at')
      .eq('task_id', id)
      .order('created_at', { ascending: false })
      .limit(80),
    sessao.supabase
      .from('task_comments')
      .select('id, task_id, autor_id, corpo, mentions, created_at')
      .eq('task_id', id)
      .order('created_at', { ascending: true })
      .limit(200),
  ])

  const actorIds = [
    ...new Set([
      ...(events || []).map((e: { actor_id: string | null }) => e.actor_id).filter(Boolean),
      ...(comments || []).map((c: { autor_id: string }) => c.autor_id),
      tarefa.criado_por,
    ]),
  ] as string[]

  const nomeMap = new Map<string, string>()
  if (actorIds.length) {
    const { data: laws } = await sessao.supabase
      .from('lawyers')
      .select('id, name')
      .in('id', actorIds)
    for (const l of laws || []) {
      nomeMap.set(l.id as string, (l.name as string) || '—')
    }
  }

  const podeVerAutorReal =
    perms.isDono || tarefa.criado_por === sessao.user.id || !tarefa.ocultar_criador

  const eventos = (events || []).map((e: Record<string, unknown>) => {
    const actorId = e.actor_id ? String(e.actor_id) : null
    let actorNome = actorId ? nomeMap.get(actorId) || null : null
    if (
      tarefa.ocultar_criador &&
      actorId === tarefa.criado_por &&
      !podeVerAutorReal &&
      (e.tipo === 'criada' || e.tipo === 'campo')
    ) {
      actorNome = null
    }
    return {
      ...e,
      actor_nome: actorNome,
    }
  })

  const comentarios = (comments || []).map((c: Record<string, unknown>) => ({
    ...c,
    autor_nome: nomeMap.get(String(c.autor_id)) || null,
  }))

  return Response.json({
    tarefa,
    eventos,
    comentarios,
    criador: podeVerAutorReal
      ? { id: tarefa.criado_por, name: nomeMap.get(tarefa.criado_por) || null }
      : { id: null, name: null, anonimo: true },
    permissoes: {
      podeAtribuir: perms.officeId ? usuarioPode(perms, 'create_assign_tasks') : false,
      isDono: perms.isDono,
      officeId: perms.officeId,
    },
  })
}

export async function PATCH(req: Request, ctx: RouteContext<'/api/tarefas/[id]'>) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  if (!id) return Response.json({ error: 'id_obrigatorio' }, { status: 400 })

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return Response.json({ error: 'body_invalido' }, { status: 400 })

  const officeOverride = officeFromReq(req, body)
  const perms = await carregarPermissoesUsuario(
    sessao.supabase,
    sessao.user.id,
    officeOverride
  )

  let fetchQ = sessao.supabase.from('tasks').select('*').eq('id', id)
  if (perms.officeId) {
    fetchQ = fetchQ.or(
      montarOr(
        escapePostgrestOrEq('office_id', perms.officeId),
        'office_id.is.null',
      ),
    )
  } else {
    fetchQ = fetchQ.is('office_id', null)
  }

  const { data: atual, error: fetchErr } = await fetchQ.maybeSingle()

  if (fetchErr || !atual) {
    return Response.json({ error: 'nao_encontrada' }, { status: 404 })
  }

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

  const patch: Record<string, unknown> = {}
  const eventosPendentes: { tipo: string; mensagem: string; payload?: Record<string, unknown> }[] =
    []

  if (typeof body.titulo === 'string') {
    const t = body.titulo.trim()
    if (!t) return Response.json({ error: 'titulo_obrigatorio' }, { status: 400 })
    if (t !== atual.titulo) {
      patch.titulo = t
      eventosPendentes.push({
        tipo: 'campo',
        mensagem: 'Título atualizado',
        payload: { campo: 'titulo' },
      })
    }
  }
  if (body.descricao !== undefined) {
    patch.descricao = body.descricao == null ? null : String(body.descricao)
  }
  if (body.status !== undefined) {
    if (!isTaskStatus(body.status)) {
      return Response.json({ error: 'status_invalido' }, { status: 400 })
    }
    if (body.status !== atual.status) {
      const { patch: statusPatch, eventos } = await patchStatusComHorarios(
        sessao.supabase,
        {
          status: String(atual.status),
          iniciada_em: atual.iniciada_em as string | null,
          concluida_em: atual.concluida_em as string | null,
        },
        body.status,
        sessao.user.id
      )
      Object.assign(patch, statusPatch)
      eventosPendentes.push(...eventos)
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
    const prev = parseChecklist(atual.checklist)
    const next = parseChecklist(body.checklist)
    const prevById = new Map(prev.map((i) => [i.id, i]))
    const atorNome = (await nomeLawyer(sessao.supabase, sessao.user.id)) || 'Alguém'
    const agoraIso = new Date().toISOString()
    const stamped = next.map((item) => {
      const before = prevById.get(item.id)
      if (item.feito && (!before || !before.feito)) {
        return {
          ...item,
          feito_por: sessao.user.id,
          feito_por_nome: atorNome,
          feito_em: agoraIso,
        }
      }
      if (!item.feito && before?.feito) {
        return {
          ...item,
          feito_por: null,
          feito_por_nome: null,
          feito_em: null,
        }
      }
      // Preserva meta anterior se ainda marcado
      if (item.feito && before?.feito) {
        return {
          ...item,
          feito_por: before.feito_por || item.feito_por || null,
          feito_por_nome: before.feito_por_nome || item.feito_por_nome || null,
          feito_em: before.feito_em || item.feito_em || null,
        }
      }
      return item
    })
    patch.checklist = stamped

    for (const item of stamped) {
      const before = prevById.get(item.id)
      if (item.feito && (!before || !before.feito)) {
        eventosPendentes.push({
          tipo: 'checklist',
          mensagem: `${atorNome} concluiu: ${item.texto}`,
          payload: {
            item_id: item.id,
            texto: item.texto,
            feito: true,
            feito_por: sessao.user.id,
            feito_em: agoraIso,
          },
        })
      } else if (!item.feito && before?.feito) {
        eventosPendentes.push({
          tipo: 'checklist',
          mensagem: `${atorNome} desmarcou: ${item.texto}`,
          payload: {
            item_id: item.id,
            texto: item.texto,
            feito: false,
          },
        })
      }
    }
  }
  if (body.categoria !== undefined) {
    const cat = body.categoria
    patch.categoria =
      cat === 'administrativo' || cat === 'judicial' ? cat : null
  }
  if (body.beneficio !== undefined) {
    patch.beneficio = body.beneficio ? String(body.beneficio).trim() || null : null
  }
  if (body.document_id !== undefined) {
    patch.document_id = body.document_id ? String(body.document_id) : null
  }

  // Anonimato / visibilidade: só o criador edita
  if (body.ocultar_criador !== undefined) {
    if (!souCriador) {
      return Response.json({ error: 'so_criador_anonimato' }, { status: 403 })
    }
    patch.ocultar_criador = body.ocultar_criador === true
  }
  if (body.visibilidade !== undefined) {
    if (!souCriador) {
      return Response.json({ error: 'so_criador_visibilidade' }, { status: 403 })
    }
    patch.visibilidade = body.visibilidade === 'responsavel' ? 'responsavel' : 'equipe'
  }

  const novosResponsaveis = parseIdArray(
    body.responsavel_ids !== undefined ? body.responsavel_ids : body.responsavel_id
  )
  const novosObservadores = parseIdArray(body.observador_ids)
  const delegar = body.delegar === true || body.acao === 'delegar'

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
      patch.responsavel_id = sessao.user.id
    } else {
      patch.responsavel_id = novosResponsaveis[0]
    }

    if (mudou && patch.responsavel_id && patch.responsavel_id !== atual.responsavel_id) {
      const deNome = (await nomeLawyer(sessao.supabase, sessao.user.id)) || 'Alguém'
      const paraNome =
        (await nomeLawyer(sessao.supabase, String(patch.responsavel_id))) || 'membro'
      const hora = new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      })
      eventosPendentes.push({
        tipo: 'delegada',
        mensagem: delegar
          ? `${deNome} delegou para ${paraNome} às ${hora}`
          : `${deNome} atribuiu a ${paraNome} às ${hora}`,
        payload: {
          de: atual.responsavel_id,
          para: patch.responsavel_id,
          delegar,
        },
      })
    }
  }

  if (Object.keys(patch).length === 0 && novosResponsaveis === null && novosObservadores === null) {
    return Response.json({ tarefa: await enrichTask(sessao.supabase, atual as Record<string, unknown>) })
  }

  let data = atual
  if (Object.keys(patch).length > 0) {
    let upd = await sessao.supabase
      .from('tasks')
      .update(asDbPatch<'tasks'>(patch as Record<string, unknown>) as never)
      .eq('id', id)
      .select('*')
      .maybeSingle()
    if (
      upd.error &&
      (upd.error.message?.includes('categoria') || upd.error.message?.includes('beneficio'))
    ) {
      const retryPatch = { ...patch }
      delete retryPatch.categoria
      delete retryPatch.beneficio
      upd = await sessao.supabase
        .from('tasks')
        .update(asDbPatch<'tasks'>(retryPatch as Record<string, unknown>) as never)
        .eq('id', id)
        .select('*')
        .maybeSingle()
    }
    if (upd.error) {
      console.error('[tarefas PATCH]', upd.error.message, upd.error.code, upd.error.details)
      return Response.json({ error: upd.error.message }, { status: 500 })
    }
    data = upd.data || atual
  }

  for (const ev of eventosPendentes) {
    await registrarEventoTarefa(sessao.supabase, {
      taskId: id,
      actorId: sessao.user.id,
      tipo: ev.tipo,
      mensagem: ev.mensagem,
      payload: ev.payload,
    })
  }

  if (novosResponsaveis !== null) {
    const ids = !perms.officeId ? [sessao.user.id] : podeAtribuir ? novosResponsaveis : [sessao.user.id]
    await sincronizarAssignees(sessao.supabase, id, ids)
    const novos = ids.filter((x) => x !== sessao.user.id && x !== atual.responsavel_id)
    if (novos.length) {
      const anon = !!atual.ocultar_criador
      await notificarParticipantes(sessao.supabase, {
        lawyerIds: novos,
        excluirId: sessao.user.id,
        titulo: String(data?.titulo || atual.titulo),
        taskId: id,
        prefixo: anon
          ? 'Tarefa atribuída anonimamente'
          : delegar
            ? 'Tarefa delegada a você'
            : 'Tarefa atribuída a você',
        tipo: 'task_assigned',
        atorId: anon ? null : sessao.user.id,
        officeId: perms.officeId,
      })
    }
  }

  if (novosObservadores !== null && (podeAtribuir || souCriador)) {
    const ids = !perms.officeId ? [] : novosObservadores
    await sincronizarWatchers(sessao.supabase, id, ids)
    if (ids.length) {
      const anon = !!atual.ocultar_criador
      await notificarParticipantes(sessao.supabase, {
        lawyerIds: ids,
        excluirId: sessao.user.id,
        titulo: String(data?.titulo || atual.titulo),
        taskId: id,
        prefixo: 'Você passou a acompanhar',
        tipo: 'task_assigned',
        atorId: anon ? null : sessao.user.id,
        officeId: perms.officeId,
      })
    }
  }

  if (patch.status === 'concluida' && atual.status !== 'concluida') {
    const { watchers, assignees } = await carregarParticipantes(sessao.supabase, [id])
    const destinatarios = [
      ...(watchers.get(id) || []),
      String(atual.criado_por || ''),
    ].filter((x) => x && x !== sessao.user.id)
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
  const officeOverride = officeFromReq(req)
  const perms = await carregarPermissoesUsuario(
    sessao.supabase,
    sessao.user.id,
    officeOverride
  )

  let fetchQ = sessao.supabase.from('tasks').select('id, criado_por, office_id').eq('id', id)
  if (perms.officeId) {
    fetchQ = fetchQ.or(
      montarOr(
        escapePostgrestOrEq('office_id', perms.officeId),
        'office_id.is.null',
      ),
    )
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
