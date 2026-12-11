import {
  isTaskPrioridade,
  isTaskStatus,
  normalizeTaskRow,
  parseChecklist,
} from '@/lib/tasks'
import { carregarPermissoesUsuario, usuarioPode } from '@/lib/permissions/office-roles'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function PATCH(req: Request, ctx: RouteContext<'/api/tarefas/[id]'>) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  if (!id) return Response.json({ error: 'id_obrigatorio' }, { status: 400 })

  const perms = await carregarPermissoesUsuario(sessao.supabase, sessao.user.id)
  if (!perms.officeId) return Response.json({ error: 'sem_escritorio' }, { status: 400 })

  const { data: atual, error: fetchErr } = await sessao.supabase
    .from('tasks')
    .select('*')
    .eq('id', id)
    .eq('office_id', perms.officeId)
    .maybeSingle()

  if (fetchErr || !atual) {
    return Response.json({ error: 'nao_encontrada' }, { status: 404 })
  }

  const podeAtribuir = usuarioPode(perms, 'create_assign_tasks')
  const souResponsavel = atual.responsavel_id === sessao.user.id
  const souCriador = atual.criado_por === sessao.user.id
  if (!souResponsavel && !souCriador && !podeAtribuir) {
    return Response.json({ error: 'sem_permissao' }, { status: 403 })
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
  if (body.tipo_peticao !== undefined) {
    patch.tipo_peticao = body.tipo_peticao ? String(body.tipo_peticao).trim() || null : null
  }
  if (body.checklist !== undefined) {
    patch.checklist = parseChecklist(body.checklist)
  }
  if (body.document_id !== undefined) {
    patch.document_id = body.document_id ? String(body.document_id) : null
  }

  if (body.responsavel_id !== undefined) {
    const novo = String(body.responsavel_id)
    if (novo !== atual.responsavel_id) {
      if (!podeAtribuir) {
        return Response.json({ error: 'sem_permissao_atribuir' }, { status: 403 })
      }
      patch.responsavel_id = novo
    }
  }

  if (Object.keys(patch).length === 0) {
    return Response.json({ tarefa: normalizeTaskRow(atual as Record<string, unknown>) })
  }

  const { data, error } = await sessao.supabase
    .from('tasks')
    .update(patch)
    .eq('id', id)
    .select('*')
    .maybeSingle()

  if (error) {
    console.error('[tarefas PATCH]', error.message)
    return Response.json({ error: error.message }, { status: 500 })
  }

  // Notifica se reatribuiu a outra pessoa
  if (
    patch.responsavel_id &&
    patch.responsavel_id !== sessao.user.id &&
    patch.responsavel_id !== atual.responsavel_id
  ) {
    const titulo = String(data?.titulo || atual.titulo)
    await sessao.supabase.from('notifications').insert({
      lawyer_id: patch.responsavel_id,
      title: `Nova tarefa: ${titulo}`,
      type: 'info',
      link: `/tarefas?task=${id}`,
      status: 'done',
      progress: 100,
      read: false,
    })
  }

  return Response.json({ tarefa: normalizeTaskRow(data as Record<string, unknown>) })
}

export async function DELETE(req: Request, ctx: RouteContext<'/api/tarefas/[id]'>) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const perms = await carregarPermissoesUsuario(sessao.supabase, sessao.user.id)
  if (!perms.officeId) return Response.json({ error: 'sem_escritorio' }, { status: 400 })

  const { data: atual } = await sessao.supabase
    .from('tasks')
    .select('id, criado_por')
    .eq('id', id)
    .eq('office_id', perms.officeId)
    .maybeSingle()

  if (!atual) return Response.json({ error: 'nao_encontrada' }, { status: 404 })

  const podeAtribuir = usuarioPode(perms, 'create_assign_tasks')
  if (atual.criado_por !== sessao.user.id && !podeAtribuir) {
    return Response.json({ error: 'sem_permissao' }, { status: 403 })
  }

  const { error } = await sessao.supabase.from('tasks').delete().eq('id', id)
  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ ok: true })
}
