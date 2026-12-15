/**
 * GET /api/ia-conversas/[id] — metadados + página de mensagens (últimas ~30).
 * Query: limit, before (índice exclusivo — carregar anteriores).
 *
 * Erros:
 * - 404 nao_encontrada — não existe / excluída
 * - 403 sem_permissao — existe, sem acesso
 * - 5xx erro_carregamento — falha de banco/rede (nunca como "não encontrada")
 */

import { NextResponse } from 'next/server'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  fatiarMensagens,
  obterPapelConversa,
} from '@/lib/ia/conversa-acesso'
import { logAuditoriaConversaIa } from '@/lib/ia/conversa-auditoria'
import { isUndefinedColumnError } from '@/lib/supabase/query-errors'
import type { IaMessage } from '@/lib/ia-message'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/** Preferido → fallback se colunas extras ainda não existirem (mesmo padrão da lista). */
const META_SELECTS = [
  'id, title, updated_at, pasta, client_id, title_locked, pinned, pinned_at, conversation_type, document_generated, lawyer_id',
  'id, title, updated_at, pasta, client_id, lawyer_id',
  'id, title, updated_at, lawyer_id',
] as const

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

async function conversaExisteSemRls(id: string): Promise<boolean | null> {
  try {
    const { tryCreateAdminClient } = await import('@/lib/supabase/admin')
    const admin = tryCreateAdminClient()
    if (!admin) return null
    const { data, error } = await admin
      .from('ia_conversations')
      .select('id')
      .eq('id', id)
      .maybeSingle()
    if (error) return null
    return Boolean(data)
  } catch {
    return null
  }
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
    if (acessoConv.motivo === 'erro_carregamento') {
      return NextResponse.json(
        {
          error: 'erro_carregamento',
          message: 'Não foi possível carregar a conversa agora',
        },
        { status: 503 },
      )
    }
    if (acessoConv.motivo === 'sem_permissao') {
      return NextResponse.json(
        { error: 'sem_permissao', message: 'Você não tem acesso a esta conversa' },
        { status: 403 },
      )
    }
    // nao_encontrada sob RLS — confirma existência sem vazar dados da conversa
    const existe = await conversaExisteSemRls(id)
    if (existe === true) {
      return NextResponse.json(
        { error: 'sem_permissao', message: 'Você não tem acesso a esta conversa' },
        { status: 403 },
      )
    }
    // existe === false → 404; existe === null (sem admin) → 404 (sem vazar conteúdo)
    return NextResponse.json(
      { error: 'nao_encontrada', message: 'Conversa não encontrada' },
      { status: 404 },
    )
  }

  let meta: Record<string, unknown> | null = null
  let metaErrMsg: string | null = null
  for (const select of META_SELECTS) {
    const res = await supabase.from('ia_conversations').select(select).eq('id', id).maybeSingle()
    if (!res.error) {
      meta = (res.data as Record<string, unknown> | null) ?? null
      metaErrMsg = null
      break
    }
    metaErrMsg = res.error.message
    if (isUndefinedColumnError(res.error)) continue
    console.error('[ia-conversas/id] meta:', res.error.message)
    return NextResponse.json(
      {
        error: 'erro_carregamento',
        message: 'Não foi possível carregar a conversa agora',
      },
      { status: 503 },
    )
  }

  if (metaErrMsg && !meta) {
    console.error('[ia-conversas/id] meta fallbacks esgotados:', metaErrMsg)
    return NextResponse.json(
      {
        error: 'erro_carregamento',
        message: 'Não foi possível carregar a conversa agora',
      },
      { status: 503 },
    )
  }

  if (!meta) {
    // Acesso OK mas linha sumiu — raríssimo; não tratar erro de coluna como 404
    return NextResponse.json(
      { error: 'nao_encontrada', message: 'Conversa não encontrada' },
      { status: 404 },
    )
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
    const { data: full, error: fullErr } = await supabase
      .from('ia_conversations')
      .select('messages')
      .eq('id', id)
      .maybeSingle()
    if (fullErr) {
      console.error('[ia-conversas/id] messages:', fullErr.message)
      return NextResponse.json(
        {
          error: 'erro_carregamento',
          message: 'Não foi possível carregar a conversa agora',
        },
        { status: 503 },
      )
    }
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

  const lawyerId = typeof meta.lawyer_id === 'string' ? meta.lawyer_id : null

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
      lawyer_id: lawyerId,
    },
    papel: acessoConv.papel,
    messages: page.messages,
    total: page.total,
    startIndex: page.startIndex,
    hasMore: page.hasMore,
  })
}
