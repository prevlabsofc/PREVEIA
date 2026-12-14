/**
 * POST /api/ia-conversas/[id]/pedir-acesso — solicita acesso ao dono.
 * PATCH — dono aprova/recusa { pedidoId, acao: 'aprovar'|'recusar', papel? }
 */

import { NextResponse } from 'next/server'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  obterPapelConversa,
  podeGerenciarAcessos,
} from '@/lib/ia/conversa-acesso'
import { logAuditoriaConversaIa } from '@/lib/ia/conversa-auditoria'
import { criarNotificacoes, NOTIF_TIPO } from '@/lib/notifications'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const { sessao, acesso } = contexto
  const { supabase, user } = sessao
  const { id } = await ctx.params

  const jaTem = await obterPapelConversa(supabase, id, user.id)
  if (jaTem.ok) {
    return NextResponse.json({ ok: true, ja_tem_acesso: true, papel: jaTem.papel })
  }

  // Confirma que a conversa existe (admin bypass RLS se necessário via select sem acesso → 404)
  const { data: conv } = await supabase
    .from('ia_conversations')
    .select('id, lawyer_id, title')
    .eq('id', id)
    .maybeSingle()

  // Sem SELECT (RLS) — usar service role só para achar dono se o user não vê a linha
  let donoId: string | null =
    conv && typeof conv.lawyer_id === 'string' ? conv.lawyer_id : null
  let titulo = (conv?.title as string) || 'Conversa Marple IA'

  if (!donoId) {
    const { tryCreateAdminClient } = await import('@/lib/supabase/admin')
    const admin = tryCreateAdminClient()
    if (!admin) {
      return NextResponse.json({ error: 'nao_encontrada' }, { status: 404 })
    }
    const { data: adminConv } = await admin
      .from('ia_conversations')
      .select('id, lawyer_id, title')
      .eq('id', id)
      .maybeSingle()
    if (!adminConv) {
      return NextResponse.json({ error: 'nao_encontrada' }, { status: 404 })
    }
    donoId = adminConv.lawyer_id as string
    titulo = (adminConv.title as string) || titulo
  }

  if (donoId === user.id) {
    return NextResponse.json({ ok: true, ja_tem_acesso: true, papel: 'dono' })
  }

  const { data: pedido, error } = await supabase
    .from('conversa_pedidos_acesso')
    .upsert(
      {
        conversa_id: id,
        usuario_id: user.id,
        status: 'pendente',
        resolvido_por: null,
        resolvido_em: null,
      },
      { onConflict: 'conversa_id,usuario_id' },
    )
    .select('id, status, criado_em')
    .single()

  if (error) {
    console.error('[ia-conversas/pedir-acesso]', error.message)
    return NextResponse.json({ error: 'Falha ao pedir acesso' }, { status: 500 })
  }

  void logAuditoriaConversaIa(supabase, {
    lawyerId: user.id,
    lawyerName: acesso.nome,
    action: 'IA_CONVERSA_PEDIR_ACESSO',
    conversaId: id,
    officeId: acesso.officeId,
  })

  void criarNotificacoes(supabase, {
    userIds: [donoId],
    titulo: 'Pedido de acesso à conversa Marple IA',
    tipo: NOTIF_TIPO.iaPedidoAcesso,
    corpo: `${acesso.nome || 'Alguém'} pediu acesso a “${titulo}”.`,
    link: `/ia/c/${id}`,
    atorId: user.id,
    refId: id,
    officeId: acesso.officeId,
    meta: { conversa_id: id, pedido_id: pedido?.id },
  })

  return NextResponse.json({ ok: true, pedido })
}

export async function PATCH(req: Request, ctx: Ctx) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const { sessao, acesso } = contexto
  const { supabase, user } = sessao
  const { id } = await ctx.params

  const acessoConv = await obterPapelConversa(supabase, id, user.id)
  if (!acessoConv.ok || !podeGerenciarAcessos(acessoConv.papel)) {
    return NextResponse.json({ error: 'sem_permissao' }, { status: 403 })
  }

  const body = (await req.json().catch(() => ({}))) as {
    pedidoId?: string
    usuarioId?: string
    acao?: 'aprovar' | 'recusar'
    papel?: 'visualizador' | 'editor'
  }

  if (body.acao !== 'aprovar' && body.acao !== 'recusar') {
    return NextResponse.json({ error: 'acao inválida' }, { status: 400 })
  }

  let q = supabase.from('conversa_pedidos_acesso').select('*').eq('conversa_id', id)
  if (body.pedidoId) q = q.eq('id', body.pedidoId)
  else if (body.usuarioId) q = q.eq('usuario_id', body.usuarioId)
  else return NextResponse.json({ error: 'pedidoId ou usuarioId' }, { status: 400 })

  const { data: pedido } = await q.eq('status', 'pendente').maybeSingle()
  if (!pedido) {
    return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })
  }

  const agora = new Date().toISOString()

  if (body.acao === 'recusar') {
    await supabase
      .from('conversa_pedidos_acesso')
      .update({
        status: 'recusado',
        resolvido_por: user.id,
        resolvido_em: agora,
      })
      .eq('id', pedido.id)

    void logAuditoriaConversaIa(supabase, {
      lawyerId: user.id,
      lawyerName: acesso.nome,
      action: 'IA_CONVERSA_RECUSAR_ACESSO',
      conversaId: id,
      alvoUsuarioId: pedido.usuario_id,
      officeId: acesso.officeId,
    })

    return NextResponse.json({ ok: true })
  }

  const papel = body.papel === 'editor' ? 'editor' : 'visualizador'

  const { error: shareErr } = await supabase.from('conversa_compartilhamentos').upsert(
    {
      conversa_id: id,
      usuario_id: pedido.usuario_id,
      papel,
      criado_por: user.id,
    },
    { onConflict: 'conversa_id,usuario_id' },
  )
  if (shareErr) {
    return NextResponse.json({ error: 'Falha ao conceder acesso' }, { status: 500 })
  }

  await supabase
    .from('conversa_pedidos_acesso')
    .update({
      status: 'aprovado',
      papel_sugerido: papel,
      resolvido_por: user.id,
      resolvido_em: agora,
    })
    .eq('id', pedido.id)

  void logAuditoriaConversaIa(supabase, {
    lawyerId: user.id,
    lawyerName: acesso.nome,
    action: 'IA_CONVERSA_APROVAR_ACESSO',
    conversaId: id,
    alvoUsuarioId: pedido.usuario_id,
    papel,
    officeId: acesso.officeId,
  })

  void criarNotificacoes(supabase, {
    userIds: [pedido.usuario_id],
    titulo: 'Acesso à conversa Marple IA aprovado',
    tipo: 'info',
    corpo: `Você foi adicionado como ${papel}.`,
    link: `/ia/c/${id}`,
    atorId: user.id,
    refId: id,
    officeId: acesso.officeId,
    meta: { conversa_id: id, papel },
  })

  return NextResponse.json({ ok: true, papel })
}
