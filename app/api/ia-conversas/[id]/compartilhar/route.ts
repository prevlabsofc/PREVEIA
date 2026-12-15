/**
 * GET  — lista quem tem acesso + pedidos pendentes (dono)
 * POST — adicionar pessoa { usuarioId, papel, confirmarOutroEscritorio? }
 * PATCH — alterar papel { usuarioId, papel }
 * DELETE — revogar { usuarioId } (query ou body)
 */

import { NextResponse } from 'next/server'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  obterPapelConversa,
  podeGerenciarAcessos,
} from '@/lib/ia/conversa-acesso'
import { logAuditoriaConversaIa } from '@/lib/ia/conversa-auditoria'
import { criarNotificacoes } from '@/lib/notifications'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }
type PapelShare = 'visualizador' | 'editor'

function papelShareOk(v: unknown): v is PapelShare {
  return v === 'visualizador' || v === 'editor'
}

async function mesmoEscritorio(
  supabase: Awaited<ReturnType<typeof sessaoComAcesso>> extends infer C
    ? C extends { sessao: { supabase: infer S } }
      ? S
      : never
    : never,
  a: string,
  b: string,
): Promise<boolean> {
  const { data } = await supabase
    .from('lawyers')
    .select('id, office_id')
    .in('id', [a, b])
  const rows = data || []
  const oa = rows.find((r) => r.id === a)?.office_id
  const ob = rows.find((r) => r.id === b)?.office_id
  return Boolean(oa && ob && oa === ob)
}

export async function GET(req: Request, ctx: Ctx) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const { sessao } = contexto
  const { supabase, user } = sessao
  const { id } = await ctx.params

  const acesso = await obterPapelConversa(supabase, id, user.id)
  if (!acesso.ok) {
    const status =
      acesso.motivo === 'nao_encontrada' ? 404 : acesso.motivo === 'erro_carregamento' ? 503 : 403
    return NextResponse.json({ error: acesso.motivo }, { status })
  }

  const { data: shares } = await supabase
    .from('conversa_compartilhamentos')
    .select('id, usuario_id, papel, criado_por, criado_em')
    .eq('conversa_id', id)
    .order('criado_em', { ascending: true })

  const userIds = Array.from(
    new Set([
      acesso.donoId,
      ...(shares || []).map((s) => s.usuario_id),
    ]),
  )
  const { data: lawyers } = await supabase
    .from('lawyers')
    .select('id, name, email, selfie_url, office_id')
    .in('id', userIds)

  const byId = new Map((lawyers || []).map((l) => [l.id as string, l]))

  const pessoas = [
    {
      usuario_id: acesso.donoId,
      papel: 'dono' as const,
      nome: (byId.get(acesso.donoId)?.name as string) || 'Dono',
      email: (byId.get(acesso.donoId)?.email as string) || null,
      selfie_url: (byId.get(acesso.donoId)?.selfie_url as string) || null,
      office_id: (byId.get(acesso.donoId)?.office_id as string) || null,
      compartilhamento_id: null as string | null,
    },
    ...(shares || []).map((s) => ({
      usuario_id: s.usuario_id,
      papel: s.papel as PapelShare,
      nome: (byId.get(s.usuario_id)?.name as string) || 'Usuário',
      email: (byId.get(s.usuario_id)?.email as string) || null,
      selfie_url: (byId.get(s.usuario_id)?.selfie_url as string) || null,
      office_id: (byId.get(s.usuario_id)?.office_id as string) || null,
      compartilhamento_id: s.id,
    })),
  ]

  let pedidos: Array<{
    id: string
    usuario_id: string
    status: string
    criado_em: string
    nome: string | null
    email: string | null
  }> = []

  if (podeGerenciarAcessos(acesso.papel)) {
    const { data: peds } = await supabase
      .from('conversa_pedidos_acesso')
      .select('id, usuario_id, status, criado_em')
      .eq('conversa_id', id)
      .eq('status', 'pendente')
      .order('criado_em', { ascending: false })
    const pedIds = (peds || []).map((p) => p.usuario_id)
    const { data: pedLawyers } =
      pedIds.length > 0
        ? await supabase.from('lawyers').select('id, name, email').in('id', pedIds)
        : { data: [] as Array<{ id: string; name: string | null; email: string | null }> }
    const pedBy = new Map((pedLawyers || []).map((l) => [l.id as string, l]))
    pedidos = (peds || []).map((p) => ({
      id: p.id,
      usuario_id: p.usuario_id,
      status: p.status,
      criado_em: p.criado_em,
      nome: (pedBy.get(p.usuario_id)?.name as string) || null,
      email: (pedBy.get(p.usuario_id)?.email as string) || null,
    }))
  }

  return NextResponse.json({
    papel: acesso.papel,
    pessoas,
    pedidos,
    link: `/ia/c/${id}`,
  })
}

export async function POST(req: Request, ctx: Ctx) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const { sessao, acesso } = contexto
  const { supabase, user } = sessao
  const { id } = await ctx.params

  const acessoConv = await obterPapelConversa(supabase, id, user.id)
  if (!acessoConv.ok) {
    const status = acessoConv.motivo === 'erro_carregamento' ? 503 : 403
    return NextResponse.json({ error: acessoConv.motivo }, { status })
  }
  if (!podeGerenciarAcessos(acessoConv.papel)) {
    return NextResponse.json({ error: 'sem_permissao' }, { status: 403 })
  }

  const body = (await req.json().catch(() => ({}))) as {
    usuarioId?: string
    papel?: string
    confirmarOutroEscritorio?: boolean
  }
  const usuarioId = typeof body.usuarioId === 'string' ? body.usuarioId.trim() : ''
  if (!usuarioId || !papelShareOk(body.papel)) {
    return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
  }
  if (usuarioId === user.id || usuarioId === acessoConv.donoId) {
    return NextResponse.json({ error: 'Não é possível compartilhar consigo mesmo' }, { status: 400 })
  }

  const { data: alvo } = await supabase
    .from('lawyers')
    .select('id, name, email, office_id')
    .eq('id', usuarioId)
    .maybeSingle()
  if (!alvo) {
    return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 })
  }

  const mesmo = await mesmoEscritorio(supabase, user.id, usuarioId)
  if (!mesmo && !body.confirmarOutroEscritorio) {
    return NextResponse.json(
      {
        error: 'outro_escritorio',
        message:
          'Esta conversa pode conter dados de clientes (dados sensíveis, LGPD). Confirme para compartilhar com usuário de outro escritório.',
      },
      { status: 409 },
    )
  }

  const { data: row, error } = await supabase
    .from('conversa_compartilhamentos')
    .upsert(
      {
        conversa_id: id,
        usuario_id: usuarioId,
        papel: body.papel,
        criado_por: user.id,
      },
      { onConflict: 'conversa_id,usuario_id' },
    )
    .select('id, usuario_id, papel, criado_em')
    .single()

  if (error) {
    console.error('[ia-conversas/compartilhar] insert:', error.message)
    return NextResponse.json({ error: 'Falha ao compartilhar' }, { status: 500 })
  }

  void logAuditoriaConversaIa(supabase, {
    lawyerId: user.id,
    lawyerName: acesso.nome,
    action: 'IA_CONVERSA_COMPARTILHAR',
    conversaId: id,
    alvoUsuarioId: usuarioId,
    papel: body.papel,
    officeId: acesso.officeId,
  })

  void criarNotificacoes(supabase, {
    userIds: [usuarioId],
    titulo: 'Conversa Marple IA compartilhada com você',
    tipo: 'info',
    corpo: `${acesso.nome || 'Alguém'} compartilhou uma conversa (${body.papel}).`,
    link: `/ia/c/${id}`,
    atorId: user.id,
    refId: id,
    officeId: acesso.officeId,
    meta: { conversa_id: id, papel: body.papel },
  })

  return NextResponse.json({ ok: true, compartilhamento: row })
}

export async function PATCH(req: Request, ctx: Ctx) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const { sessao, acesso } = contexto
  const { supabase, user } = sessao
  const { id } = await ctx.params

  const acessoConv = await obterPapelConversa(supabase, id, user.id)
  if (!acessoConv.ok) {
    const status = acessoConv.motivo === 'erro_carregamento' ? 503 : 403
    return NextResponse.json({ error: acessoConv.motivo }, { status })
  }
  if (!podeGerenciarAcessos(acessoConv.papel)) {
    return NextResponse.json({ error: 'sem_permissao' }, { status: 403 })
  }

  const body = (await req.json().catch(() => ({}))) as {
    usuarioId?: string
    papel?: string
  }
  if (!body.usuarioId || !papelShareOk(body.papel)) {
    return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
  }

  const { error } = await supabase
    .from('conversa_compartilhamentos')
    .update({ papel: body.papel })
    .eq('conversa_id', id)
    .eq('usuario_id', body.usuarioId)

  if (error) {
    return NextResponse.json({ error: 'Falha ao atualizar papel' }, { status: 500 })
  }

  void logAuditoriaConversaIa(supabase, {
    lawyerId: user.id,
    lawyerName: acesso.nome,
    action: 'IA_CONVERSA_ALTERAR_PAPEL',
    conversaId: id,
    alvoUsuarioId: body.usuarioId,
    papel: body.papel,
    officeId: acesso.officeId,
  })

  return NextResponse.json({ ok: true })
}

export async function DELETE(req: Request, ctx: Ctx) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const { sessao, acesso } = contexto
  const { supabase, user } = sessao
  const { id } = await ctx.params

  const url = new URL(req.url)
  const body = (await req.json().catch(() => ({}))) as { usuarioId?: string }
  const usuarioId =
    (typeof body.usuarioId === 'string' && body.usuarioId) ||
    url.searchParams.get('usuarioId') ||
    ''

  if (!usuarioId) {
    return NextResponse.json({ error: 'usuarioId obrigatório' }, { status: 400 })
  }

  const acessoConv = await obterPapelConversa(supabase, id, user.id)
  const souDono = acessoConv.ok && podeGerenciarAcessos(acessoConv.papel)
  const souAlvo = usuarioId === user.id
  if (!souDono && !souAlvo) {
    return NextResponse.json({ error: 'sem_permissao' }, { status: 403 })
  }

  const { error } = await supabase
    .from('conversa_compartilhamentos')
    .delete()
    .eq('conversa_id', id)
    .eq('usuario_id', usuarioId)

  if (error) {
    return NextResponse.json({ error: 'Falha ao revogar' }, { status: 500 })
  }

  void logAuditoriaConversaIa(supabase, {
    lawyerId: user.id,
    lawyerName: acesso.nome,
    action: 'IA_CONVERSA_REVOGAR',
    conversaId: id,
    alvoUsuarioId: usuarioId,
    officeId: acesso.officeId,
  })

  return NextResponse.json({ ok: true })
}
