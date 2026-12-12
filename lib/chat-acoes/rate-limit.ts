import 'server-only'

/**
 * Limite: no máximo 20 ações/minuto por usuário (contagem no servidor).
 * Prefere contagem em chat_acoes_log; fallback in-memory se a tabela ainda
 * não existir (migration não aplicada).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  CHAT_ACOES_RATE_JANELA_MS,
  CHAT_ACOES_RATE_MAX,
} from '@/lib/chat-acoes/tipos'

const memoria = new Map<string, { count: number; resetAt: number }>()

function rateMemoria(userId: string): boolean {
  const now = Date.now()
  const rec = memoria.get(userId)
  if (!rec || now > rec.resetAt) {
    memoria.set(userId, { count: 1, resetAt: now + CHAT_ACOES_RATE_JANELA_MS })
    return true
  }
  if (rec.count >= CHAT_ACOES_RATE_MAX) return false
  rec.count++
  return true
}

export async function checarRateAcoesChat(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ ok: true } | { ok: false; mensagem: string }> {
  const desde = new Date(Date.now() - CHAT_ACOES_RATE_JANELA_MS).toISOString()

  try {
    const { count, error } = await supabase
      .from('chat_acoes_log')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', desde)

    if (error) {
      // Tabela pode não existir ainda — fallback memória.
      if (!rateMemoria(userId)) {
        return {
          ok: false,
          mensagem: 'Muitas ações em pouco tempo. Aguarde cerca de 1 minuto e tente de novo.',
        }
      }
      return { ok: true }
    }

    if ((count ?? 0) >= CHAT_ACOES_RATE_MAX) {
      return {
        ok: false,
        mensagem: 'Muitas ações em pouco tempo. Aguarde cerca de 1 minuto e tente de novo.',
      }
    }

    // Também registra tentativa na memória para pendentes (ainda sem log).
    rateMemoria(userId)
    return { ok: true }
  } catch {
    if (!rateMemoria(userId)) {
      return {
        ok: false,
        mensagem: 'Muitas ações em pouco tempo. Aguarde cerca de 1 minuto e tente de novo.',
      }
    }
    return { ok: true }
  }
}
