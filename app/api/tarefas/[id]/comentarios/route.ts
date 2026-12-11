import { extrairMentions, nomeLawyer, registrarEventoTarefa } from '@/lib/tarefas-eventos'
import { notificarParticipantes } from '@/lib/tarefas-participantes'
import { carregarPermissoesUsuario } from '@/lib/permissions/office-roles'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function officeFromReq(req: Request, body?: Record<string, unknown> | null): string | null {
  const url = new URL(req.url)
  const fromQuery = url.searchParams.get('office_id')
  if (fromQuery?.trim()) return fromQuery.trim()
  const header = req.headers.get('x-office-id')
  if (header?.trim()) return header.trim()
  if (body?.office_id) return String(body.office_id).trim() || null
  return null
}

/** POST /api/tarefas/[id]/comentarios */
export async function POST(req: Request, ctx: RouteContext<'/api/tarefas/[id]/comentarios'>) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return Response.json({ error: 'body_invalido' }, { status: 400 })

  const corpo = String(body.corpo || '').trim()
  if (!corpo) return Response.json({ error: 'corpo_obrigatorio' }, { status: 400 })

  const officeOverride = officeFromReq(req, body)
  const perms = await carregarPermissoesUsuario(
    sessao.supabase,
    sessao.user.id,
    officeOverride
  )

  const { data: tarefa } = await sessao.supabase
    .from('tasks')
    .select('id, titulo, office_id, ocultar_criador, criado_por')
    .eq('id', id)
    .maybeSingle()

  if (!tarefa) return Response.json({ error: 'nao_encontrada' }, { status: 404 })

  let membros: { id: string; name: string | null }[] = []
  if (perms.officeId || tarefa.office_id) {
    const oid = (tarefa.office_id as string) || perms.officeId!
    const { data: mem } = await sessao.supabase
      .from('office_members')
      .select('lawyer_id')
      .eq('office_id', oid)
    const ids = (mem || []).map((m: { lawyer_id: string }) => m.lawyer_id)
    if (ids.length) {
      const { data: laws } = await sessao.supabase
        .from('lawyers')
        .select('id, name')
        .in('id', ids)
      membros = (laws || []).map((l) => ({
        id: l.id as string,
        name: (l.name as string) || null,
      }))
    }
  }

  const mentionsFromBody = Array.isArray(body.mentions)
    ? body.mentions.map((x) => String(x)).filter(Boolean)
    : []
  const mentions = [
    ...new Set([...mentionsFromBody, ...extrairMentions(corpo, membros)]),
  ].filter((x) => x !== sessao.user.id)

  const { data: comentario, error } = await sessao.supabase
    .from('task_comments')
    .insert({
      task_id: id,
      autor_id: sessao.user.id,
      corpo,
      mentions,
    })
    .select('*')
    .maybeSingle()

  if (error) {
    console.error('[task_comments]', error.message)
    return Response.json({ error: error.message }, { status: 500 })
  }

  const autorNome = (await nomeLawyer(sessao.supabase, sessao.user.id)) || 'Alguém'
  await registrarEventoTarefa(sessao.supabase, {
    taskId: id,
    actorId: sessao.user.id,
    tipo: 'comentario',
    mensagem: `${autorNome} comentou`,
    payload: { comment_id: comentario?.id },
  })

  if (mentions.length) {
    const anon = !!tarefa.ocultar_criador && tarefa.criado_por === sessao.user.id
    await notificarParticipantes(sessao.supabase, {
      lawyerIds: mentions,
      excluirId: sessao.user.id,
      titulo: String(tarefa.titulo),
      taskId: id,
      prefixo: anon ? 'Você foi mencionado numa tarefa' : `${autorNome} mencionou você`,
      tipo: 'task_assigned',
      atorId: anon ? null : sessao.user.id,
      officeId: (tarefa.office_id as string) || perms.officeId,
      corpo: corpo.slice(0, 180),
    })
  }

  return Response.json({
    comentario: {
      ...comentario,
      autor_nome: autorNome,
    },
  }, { status: 201 })
}
