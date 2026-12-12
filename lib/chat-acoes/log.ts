import 'server-only'

/**
 * Registro de ações do chat + tokens de desfazer (10 min).
 */

import { randomBytes } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { CHAT_ACOES_UNDO_TTL_MS } from '@/lib/chat-acoes/tipos'
import { resumirEntradaAcao } from '@/lib/chat-acoes/sanitizar'

export async function registrarLogAcao(
  supabase: SupabaseClient,
  opts: {
    userId: string
    officeId: string | null
    acao: string
    input: Record<string, unknown>
    resultado: string
    sucesso: boolean
    reversivel: boolean
    undoPayload?: Record<string, unknown> | null
    conversationId?: string | null
  },
): Promise<{ logId: string | null; undoToken: string | null; undoExpiresAt: string | null }> {
  const entrada = resumirEntradaAcao(opts.acao, opts.input)
  let undoToken: string | null = null
  let undoExpiresAt: string | null = null

  if (opts.reversivel && opts.sucesso) {
    undoToken = randomBytes(24).toString('hex')
    undoExpiresAt = new Date(Date.now() + CHAT_ACOES_UNDO_TTL_MS).toISOString()
  }

  const { data, error } = await supabase
    .from('chat_acoes_log')
    .insert({
      user_id: opts.userId,
      office_id: opts.officeId,
      acao: opts.acao,
      entrada_resumo: entrada,
      resultado: String(opts.resultado || '').slice(0, 2000),
      sucesso: opts.sucesso,
      reversivel: Boolean(opts.reversivel && opts.sucesso),
      undo_token: undoToken,
      undo_expires_at: undoExpiresAt,
      undo_payload: opts.undoPayload ?? null,
      conversation_id: opts.conversationId ?? null,
    })
    .select('id')
    .maybeSingle()

  if (error) {
    console.error('[chat-acoes] log:', error.message)
    return { logId: null, undoToken: null, undoExpiresAt: null }
  }

  return {
    logId: data?.id ? String(data.id) : null,
    undoToken,
    undoExpiresAt,
  }
}

export async function obterLogPorUndoToken(
  supabase: SupabaseClient,
  token: string,
  userId: string,
): Promise<{
  id: string
  acao: string
  undo_payload: Record<string, unknown> | null
  undo_expires_at: string | null
  undo_usado_em: string | null
  reversivel: boolean
} | null> {
  const { data, error } = await supabase
    .from('chat_acoes_log')
    .select('id, acao, undo_payload, undo_expires_at, undo_usado_em, reversivel')
    .eq('undo_token', token)
    .eq('user_id', userId)
    .maybeSingle()

  if (error || !data) return null
  const row = data as Record<string, unknown>
  return {
    id: String(row.id),
    acao: String(row.acao),
    undo_payload:
      row.undo_payload && typeof row.undo_payload === 'object'
        ? (row.undo_payload as Record<string, unknown>)
        : null,
    undo_expires_at: row.undo_expires_at ? String(row.undo_expires_at) : null,
    undo_usado_em: row.undo_usado_em ? String(row.undo_usado_em) : null,
    reversivel: Boolean(row.reversivel),
  }
}

export async function marcarUndoUsado(
  supabase: SupabaseClient,
  logId: string,
): Promise<boolean> {
  const { error } = await supabase
    .from('chat_acoes_log')
    .update({ undo_usado_em: new Date().toISOString() })
    .eq('id', logId)
    .is('undo_usado_em', null)
  return !error
}
