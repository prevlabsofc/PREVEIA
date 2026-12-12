/**
 * Client helper para RPC public.salvar_escritorio(jsonb).
 * Evita insert/update direto em offices (RLS no RETURNING).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Office } from '@/lib/escritorio'
import {
  emitOfficeUpdated,
  emitProfileUpdated,
} from '@/lib/perfil/profile-events'

export function mensagemErroSalvarEscritorio(
  error: { message?: string; code?: string } | null | undefined,
  fallback = 'Não foi possível salvar o escritório. Tente novamente.',
): string {
  const raw = String(error?.message || '').trim()
  const msg = raw.toLowerCase()

  if (!msg) return fallback
  if (/nao autenticado|not authenticated|jwt|session/i.test(msg)) {
    return 'Faça login novamente para salvar o escritório.'
  }
  if (/sem permissao|permission denied|not authorized/i.test(msg)) {
    return 'Você não tem permissão para alterar este escritório.'
  }
  if (
    /row-level security|violates|duplicate key|syntax error|undefined|relation|column|function/i.test(
      msg,
    )
  ) {
    return fallback
  }
  // Nunca repassa texto técnico do Postgres ao usuário
  if (/^[A-Z0-9_]+$/.test(raw) || msg.includes('postgres') || msg.includes('sql')) {
    return fallback
  }
  if (raw.length > 160 || /[{};<>]/.test(raw)) return fallback
  return fallback
}

/** Remove undefined; mantém null (vira limpeza de campo na RPC). */
export function limparDadosEscritorio(
  dados: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(dados)) {
    if (v === undefined) continue
    out[k] = v
  }
  return out
}

function emitirEventosAposSalvarEscritorio() {
  emitOfficeUpdated()
  emitProfileUpdated()
  // Compatível com listeners legados (sidebar)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('marple:escritorio-refresh'))
  }
}

export async function salvarEscritorioRpc(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, 'public', any>,
  dados: Record<string, unknown>,
): Promise<{ data: Office | null; error: string | null }> {
  const p_dados = limparDadosEscritorio(dados)
  const { data, error } = await supabase.rpc('salvar_escritorio', { p_dados })
  if (error) {
    return { data: null, error: mensagemErroSalvarEscritorio(error) }
  }
  emitirEventosAposSalvarEscritorio()
  return { data: (data as Office) || null, error: null }
}
