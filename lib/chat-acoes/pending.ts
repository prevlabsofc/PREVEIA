import 'server-only'

/**
 * Ações pendentes: token único, expira em 10 min, uso único.
 */

import { randomBytes } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { TipoCota } from '@/lib/planos/limites'
import { CHAT_ACOES_PENDENTE_TTL_MS } from '@/lib/chat-acoes/tipos'

export type CotaInfoPendente = {
  tipo: TipoCota
  quantidade: number
  usado: number
  limite: number
}

export type AcaoPendenteRow = {
  id: string
  token: string
  user_id: string
  office_id: string | null
  acao: string
  input: Record<string, unknown>
  resumo: string
  cota_info: CotaInfoPendente | null
  conversation_id: string | null
  expires_at: string
  used_at: string | null
  cancelled_at: string | null
}

function novoToken(): string {
  return randomBytes(24).toString('hex')
}

export async function criarAcaoPendente(
  supabase: SupabaseClient,
  opts: {
    userId: string
    officeId: string | null
    acao: string
    input: Record<string, unknown>
    resumo: string
    cotaInfo?: CotaInfoPendente | null
    conversationId?: string | null
  },
): Promise<{ token: string; expiresAt: string } | { error: string }> {
  const token = novoToken()
  const expiresAt = new Date(Date.now() + CHAT_ACOES_PENDENTE_TTL_MS).toISOString()

  const { error } = await supabase.from('chat_acoes_pendentes').insert({
    token,
    user_id: opts.userId,
    office_id: opts.officeId,
    acao: opts.acao,
    input: opts.input,
    resumo: opts.resumo,
    cota_info: opts.cotaInfo ?? null,
    conversation_id: opts.conversationId ?? null,
    expires_at: expiresAt,
  })

  if (error) return { error: error.message }
  return { token, expiresAt }
}

export async function obterAcaoPendente(
  supabase: SupabaseClient,
  token: string,
  userId: string,
): Promise<AcaoPendenteRow | null> {
  const { data, error } = await supabase
    .from('chat_acoes_pendentes')
    .select(
      'id, token, user_id, office_id, acao, input, resumo, cota_info, conversation_id, expires_at, used_at, cancelled_at',
    )
    .eq('token', token)
    .eq('user_id', userId)
    .maybeSingle()

  if (error || !data) return null

  const row = data as Record<string, unknown>
  const input =
    row.input && typeof row.input === 'object' && !Array.isArray(row.input)
      ? (row.input as Record<string, unknown>)
      : {}
  const cota =
    row.cota_info && typeof row.cota_info === 'object'
      ? (row.cota_info as CotaInfoPendente)
      : null

  return {
    id: String(row.id),
    token: String(row.token),
    user_id: String(row.user_id),
    office_id: row.office_id ? String(row.office_id) : null,
    acao: String(row.acao),
    input,
    resumo: String(row.resumo || ''),
    cota_info: cota,
    conversation_id: row.conversation_id ? String(row.conversation_id) : null,
    expires_at: String(row.expires_at),
    used_at: row.used_at ? String(row.used_at) : null,
    cancelled_at: row.cancelled_at ? String(row.cancelled_at) : null,
  }
}

export async function marcarPendenteUsada(
  supabase: SupabaseClient,
  id: string,
): Promise<boolean> {
  const { error } = await supabase
    .from('chat_acoes_pendentes')
    .update({ used_at: new Date().toISOString() })
    .eq('id', id)
    .is('used_at', null)
    .is('cancelled_at', null)
  return !error
}

export async function cancelarAcaoPendente(
  supabase: SupabaseClient,
  token: string,
  userId: string,
): Promise<
  | { ok: true; acao: string }
  | { ok: false; mensagem: string }
> {
  const row = await obterAcaoPendente(supabase, token, userId)
  if (!row) return { ok: false, mensagem: 'Ação pendente não encontrada.' }
  if (row.used_at) return { ok: false, mensagem: 'Esta ação já foi confirmada.' }
  if (row.cancelled_at) return { ok: true, acao: row.acao }

  const { error } = await supabase
    .from('chat_acoes_pendentes')
    .update({ cancelled_at: new Date().toISOString() })
    .eq('id', row.id)

  if (error) return { ok: false, mensagem: error.message }
  return { ok: true, acao: row.acao }
}

export function pendenteValida(row: AcaoPendenteRow): {
  ok: true
} | { ok: false; mensagem: string } {
  if (row.used_at) return { ok: false, mensagem: 'Este token já foi usado.' }
  if (row.cancelled_at) return { ok: false, mensagem: 'Esta ação foi cancelada.' }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false, mensagem: 'A confirmação expirou (10 minutos). Peça a ação novamente.' }
  }
  return { ok: true }
}
