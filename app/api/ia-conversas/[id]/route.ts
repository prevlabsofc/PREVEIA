/**
 * GET /api/ia-conversas/[id] — metadados + página de mensagens (últimas ~30).
 * Query: limit, before (índice exclusivo — carregar anteriores).
 */

import { NextResponse } from 'next/server'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  fatiarMensagens,
  obterPapelConversa,
} from '@/lib/ia/conversa-acesso'
import { logAuditoriaConversaIa } from '@/lib/ia/conversa-auditoria'
import type { IaMessage } from '@/lib/ia-message'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

function parseMessages(raw: unknown): IaMessage[] {
  if (Array.isArray(raw)) return raw as IaMessage[]
  if (typeof raw === 'string') {
    try {
      const p = JSON.parse(raw) as unknown
      return Array.isArray(p) ? (p as IaMessage[]) : []
    } catch {
      return []
    }
  }
  return []
}

export async function GET(req: Request, ctx: Ctx) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  }
  const { sessao, acesso } = contexto
  const { supabase, user } = sessao
  const { id } = await ctx.params
  if (!id) {
    return NextResponse.json({ error: 'ID inválido' }, { status: 400 })
  }

  const url = new URL(req.url)
  const limit = Math.max(1, Math.min(Number(url.searchParams.get('limit') || 30), 100))
  const beforeRaw = url.searchParams.get('before')
  const beforeIndex =
    beforeRaw == null || beforeRaw === ''
      ? null
      : Number.isFinite(Number(beforeRaw))
        ? Number(beforeRaw)
        : null

  const acessoConv = await obterPapelConversa(supabase, id, user.id)
  if (!acessoConv.ok) {
    const status = acessoConv.motivo === 'nao_encontrada' ? 404 : 403
    return NextResponse.json(
      {
        error: acessoConv.motivo === 'nao_encontrada' ? 'nao_encontrada' : 'sem_permissao',
        message:
          acessoConv.motivo === 'nao_encontrada'
            ? 'Conversa não encontrada'
            : 'Sem acesso',
      },
      { status },
    )
  }

  const { data: meta, error: metaErr } = await supabase
    .from('ia_conversations')
    .select(
      'id, title, updated_at, pasta, client_id, title_locked, pinned, pinned_at, conversation_type, document_generated, lawyer_id',
    )
    .eq('id', id)
    .maybeSingle()

  if (metaErr || !meta) {
    return NextResponse.json({ error: 'nao_encontrada', message: 'Conversa não encontrada' }, { status: 404 })
  }

  let page: {
    messages: IaMessage[]
    total: number
    startIndex: number
    hasMore: boolean
  }

  // Preferir RPC (fatia no banco); fallback JS se migration ainda não aplicada
  const { data: rpcData, error: rpcErr } = await supabase.rpc('ia_conversa_mensagens_pagina', {
    p_conversa_id: id,
    p_limit: limit,
    p_before_index: beforeIndex,
  })

  if (!rpcErr && rpcData && typeof rpcData === 'object' && !Array.isArray(rpcData)) {
    const obj = rpcData as Record<string, unknown>
    const msgs = Array.isArray(obj.messages) ? (obj.messages as IaMessage[]) : []
    page = {
      messages: msgs,
      total: typeof obj.total === 'number' ? obj.total : msgs.length,
      startIndex: typeof obj.start_index === 'number' ? obj.start_index : 0,
      hasMore: Boolean(obj.has_more),
    }
  } else {
    const { data: full } = await supabase
      .from('ia_conversations')
      .select('messages')
      .eq('id', id)
      .maybeSingle()
    page = fatiarMensagens(parseMessages(full?.messages), { limit, beforeIndex })
  }

  // Log de acesso só na abertura (sem before = página inicial), sem conteúdo
  if (beforeIndex == null) {
    void logAuditoriaConversaIa(supabase, {
      lawyerId: user.id,
      lawyerName: acesso.nome,
      action: 'IA_CONVERSA_ACESSAR',
      conversaId: id,
      papel: acessoConv.papel,
      officeId: acesso.officeId,
    })
  }

  return NextResponse.json({
    conversa: {
      id: meta.id,
      title: meta.title,
      updated_at: meta.updated_at,
      pasta: meta.pasta ?? null,
      client_id: meta.client_id ?? null,
      title_locked: Boolean(meta.title_locked),
      pinned: Boolean(meta.pinned),
      pinned_at: meta.pinned_at ?? null,
      conversation_type: meta.conversation_type ?? null,
      document_generated: Boolean(meta.document_generated),
      lawyer_id: meta.lawyer_id,
    },
    papel: acessoConv.papel,
    messages: page.messages,
    total: page.total,
    startIndex: page.startIndex,
    hasMore: page.hasMore,
  })
}
