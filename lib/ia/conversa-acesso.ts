/**
 * Papéis e checagem de acesso a conversas Marple IA.
 * Fonte de verdade no servidor — não confiar só no front.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'

export type PapelConversaIa = 'dono' | 'editor' | 'visualizador'

export type AcessoConversaIa =
  | { ok: true; papel: PapelConversaIa; donoId: string }
  | { ok: false; motivo: 'nao_encontrada' | 'sem_permissao' }

type Db = SupabaseClient<Database>

function normalizarPapel(raw: unknown): PapelConversaIa | null {
  if (raw === 'dono' || raw === 'editor' || raw === 'visualizador') return raw
  return null
}

/** Resolve papel do usuário na conversa (RPC ou fallback). */
export async function obterPapelConversa(
  db: Db,
  conversaId: string,
  userId: string,
): Promise<AcessoConversaIa> {
  const { data: rpcPapel, error: rpcErr } = await db.rpc('ia_conversa_meu_papel', {
    p_conversa_id: conversaId,
  })
  if (!rpcErr) {
    const papel = normalizarPapel(rpcPapel)
    if (!papel) {
      const { data: row } = await db
        .from('ia_conversations')
        .select('id, lawyer_id')
        .eq('id', conversaId)
        .maybeSingle()
      if (!row) return { ok: false, motivo: 'nao_encontrada' }
      return { ok: false, motivo: 'sem_permissao' }
    }
    const { data: donoRow } = await db
      .from('ia_conversations')
      .select('lawyer_id')
      .eq('id', conversaId)
      .maybeSingle()
    const donoId =
      (donoRow && typeof donoRow.lawyer_id === 'string' ? donoRow.lawyer_id : null) ||
      (papel === 'dono' ? userId : '')
    if (!donoId && papel !== 'dono') {
      // RPC disse que tem papel; SELECT falhou (ex.: migration parcial) — ainda assim OK
      return { ok: true, papel, donoId: userId }
    }
    return { ok: true, papel, donoId: donoId || userId }
  }

  // Fallback se RPC ainda não existir
  const { data: conv, error } = await db
    .from('ia_conversations')
    .select('id, lawyer_id')
    .eq('id', conversaId)
    .maybeSingle()
  if (error) return { ok: false, motivo: 'nao_encontrada' }
  if (!conv) return { ok: false, motivo: 'nao_encontrada' }
  const lawyerId = typeof conv.lawyer_id === 'string' ? conv.lawyer_id : null
  if (lawyerId === userId) {
    return { ok: true, papel: 'dono', donoId: userId }
  }

  const { data: share } = await db
    .from('conversa_compartilhamentos')
    .select('papel')
    .eq('conversa_id', conversaId)
    .eq('usuario_id', userId)
    .maybeSingle()
  const papel = normalizarPapel(share?.papel)
  if (!papel || !lawyerId) return { ok: false, motivo: 'sem_permissao' }
  return { ok: true, papel, donoId: lawyerId }
}

export function podeLerConversa(papel: PapelConversaIa): boolean {
  return papel === 'dono' || papel === 'editor' || papel === 'visualizador'
}

export function podeEnviarMensagem(papel: PapelConversaIa): boolean {
  return papel === 'dono' || papel === 'editor'
}

export function podeGerarPeca(papel: PapelConversaIa): boolean {
  return papel === 'dono' || papel === 'editor'
}

export function podeRenomear(papel: PapelConversaIa): boolean {
  return papel === 'dono' || papel === 'editor'
}

export function podeGerenciarAcessos(papel: PapelConversaIa): boolean {
  return papel === 'dono'
}

export function podeExcluirConversa(papel: PapelConversaIa): boolean {
  return papel === 'dono'
}

export function podeBaixarDocumento(papel: PapelConversaIa): boolean {
  return podeLerConversa(papel)
}

export function podeEditarDocumento(papel: PapelConversaIa): boolean {
  return papel === 'dono' || papel === 'editor'
}

/** Fatia mensagens: últimas `limit` a partir do fim, ou anteriores a `beforeIndex`. */
export function fatiarMensagens<T>(
  messages: T[],
  opts: { limit?: number; beforeIndex?: number | null } = {},
): { messages: T[]; total: number; startIndex: number; hasMore: boolean } {
  const total = messages.length
  const limit = Math.max(1, Math.min(opts.limit ?? 30, 100))
  const end =
    opts.beforeIndex == null ? total : Math.max(0, Math.min(opts.beforeIndex, total))
  const startIndex = Math.max(0, end - limit)
  return {
    messages: messages.slice(startIndex, end),
    total,
    startIndex,
    hasMore: startIndex > 0,
  }
}
