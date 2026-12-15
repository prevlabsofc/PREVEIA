/**
 * Papéis e checagem de acesso a conversas Marple IA.
 * Fonte de verdade no servidor — não confiar só no front.
 *
 * Ordem: dono (lawyer_id) → compartilhado → membro do escritório.
 * Se tabelas/funções de compartilhamento não existirem, ignora com segurança.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { isUndefinedColumnError } from '@/lib/supabase/query-errors'

export type PapelConversaIa = 'dono' | 'editor' | 'visualizador'

export type MotivoAcessoNegado =
  | 'nao_encontrada'
  | 'sem_permissao'
  | 'erro_carregamento'

export type AcessoConversaIa =
  | { ok: true; papel: PapelConversaIa; donoId: string }
  | { ok: false; motivo: MotivoAcessoNegado }

type Db = SupabaseClient<Database>

type ConversaAcessoRow = {
  id: string
  lawyer_id: string | null
  office_id?: string | null
}

function normalizarPapel(raw: unknown): PapelConversaIa | null {
  if (raw === 'dono' || raw === 'editor' || raw === 'visualizador') return raw
  return null
}

/** Relação/tabela ausente (migration ainda não aplicada). */
export function isMissingRelationError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { code?: string | null; message?: string | null }
  const code = String(e.code || '')
  const msg = e.message || ''
  if (code === 'PGRST205' || code === '42P01') return true
  return /does not exist|schema cache|Could not find the table/i.test(msg)
}

/** Função RPC ausente no schema cache. */
export function isMissingRpcError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { code?: string | null; message?: string | null }
  const code = String(e.code || '')
  const msg = e.message || ''
  if (code === 'PGRST202' || code === '42883') return true
  return /Could not find the function|does not exist/i.test(msg)
}

function lerConversaAcessoRow(data: unknown): ConversaAcessoRow | null {
  if (!data || typeof data !== 'object') return null
  const row = data as Record<string, unknown>
  if (typeof row.id !== 'string') return null
  return {
    id: row.id,
    lawyer_id: typeof row.lawyer_id === 'string' ? row.lawyer_id : null,
    office_id: typeof row.office_id === 'string' ? row.office_id : null,
  }
}

async function carregarConversaAcesso(
  db: Db,
  conversaId: string,
): Promise<
  | { ok: true; row: ConversaAcessoRow | null }
  | { ok: false; motivo: 'erro_carregamento' }
> {
  // ia_conversations é tipada de forma frouxa — select('*' evita ParserError do client.
  const { data, error } = await db
    .from('ia_conversations')
    .select('*')
    .eq('id', conversaId)
    .maybeSingle()
  if (error) {
    if (isUndefinedColumnError(error) || isMissingRelationError(error)) {
      return { ok: false, motivo: 'erro_carregamento' }
    }
    return { ok: false, motivo: 'erro_carregamento' }
  }
  if (!data) return { ok: true, row: null }
  return { ok: true, row: lerConversaAcessoRow(data) }
}

async function papelCompartilhado(
  db: Db,
  conversaId: string,
  userId: string,
): Promise<PapelConversaIa | null | 'indisponivel'> {
  const { data, error } = await db
    .from('conversa_compartilhamentos')
    .select('papel')
    .eq('conversa_id', conversaId)
    .eq('usuario_id', userId)
    .maybeSingle()
  if (error) {
    if (isMissingRelationError(error) || isUndefinedColumnError(error)) {
      return 'indisponivel'
    }
    // Erro inesperado na tabela de share — não derruba o dono (já resolvido antes).
    return 'indisponivel'
  }
  const papel = normalizarPapel(data?.papel)
  return papel === 'editor' || papel === 'visualizador' ? papel : null
}

async function ehMembroEscritorio(
  db: Db,
  officeId: string,
  userId: string,
): Promise<boolean | 'erro'> {
  // 1) RPC canônica (se existir)
  const { data: rpcOk, error: rpcErr } = await db.rpc('can_access_office', {
    p_office_id: officeId,
  })
  if (!rpcErr) return Boolean(rpcOk)

  if (!isMissingRpcError(rpcErr)) {
    // Outro erro na RPC — tenta fallbacks
  }

  // 2) lawyers.office_id
  const { data: lawyer, error: lawErr } = await db
    .from('lawyers')
    .select('office_id')
    .eq('id', userId)
    .maybeSingle()
  if (!lawErr && lawyer && typeof lawyer.office_id === 'string') {
    if (lawyer.office_id === officeId) return true
  }

  // 3) office_members
  const { data: member, error: memErr } = await db
    .from('office_members')
    .select('office_id')
    .eq('office_id', officeId)
    .eq('lawyer_id', userId)
    .maybeSingle()
  if (memErr) {
    if (isMissingRelationError(memErr) || isUndefinedColumnError(memErr)) return false
    return 'erro'
  }
  return Boolean(member)
}

/**
 * Resolve papel do usuário na conversa.
 * Dono (lawyer_id) sempre vence; compartilhamento e escritório só entram depois.
 */
export async function obterPapelConversa(
  db: Db,
  conversaId: string,
  userId: string,
): Promise<AcessoConversaIa> {
  const carregada = await carregarConversaAcesso(db, conversaId)
  if (!carregada.ok) return { ok: false, motivo: 'erro_carregamento' }

  if (carregada.row) {
    const { lawyer_id: lawyerId, office_id: officeId } = carregada.row

    // 1) Dono — mesmo campo da lista (lawyer_id)
    if (lawyerId && lawyerId === userId) {
      return { ok: true, papel: 'dono', donoId: userId }
    }

    // 2) Compartilhamento (ignora se migration não aplicada)
    const share = await papelCompartilhado(db, conversaId, userId)
    if (share === 'editor' || share === 'visualizador') {
      return {
        ok: true,
        papel: share,
        donoId: lawyerId || userId,
      }
    }

    // 3) Membro autorizado do escritório → leitura
    if (officeId) {
      const membro = await ehMembroEscritorio(db, officeId, userId)
      if (membro === true) {
        return {
          ok: true,
          papel: 'visualizador',
          donoId: lawyerId || userId,
        }
      }
      if (membro === 'erro') {
        return { ok: false, motivo: 'erro_carregamento' }
      }
    }

    return { ok: false, motivo: 'sem_permissao' }
  }

  // Linha invisível sob RLS: tenta RPC (SECURITY DEFINER) só como dica de papel;
  // existência real (404 vs 403) é resolvida na rota com admin se preciso.
  const { data: rpcPapel, error: rpcErr } = await db.rpc('ia_conversa_meu_papel', {
    p_conversa_id: conversaId,
  })
  if (!rpcErr) {
    const papel = normalizarPapel(rpcPapel)
    if (papel) {
      return { ok: true, papel, donoId: papel === 'dono' ? userId : userId }
    }
    // RPC null: conversa pode existir sem acesso — rota distingue com admin
    return { ok: false, motivo: 'nao_encontrada' }
  }

  if (isMissingRpcError(rpcErr)) {
    return { ok: false, motivo: 'nao_encontrada' }
  }

  return { ok: false, motivo: 'erro_carregamento' }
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
