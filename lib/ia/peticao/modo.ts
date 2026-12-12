/**
 * Flag PETICAO_MODO por escritório (offices.peticao_modo).
 * Default: 'sonnet' — fluxo atual sem regressão.
 */

import { createAdminClient } from '@/lib/supabase/admin'
import {
  PETICAO_MODO_PADRAO,
  type PeticaoModo,
} from './tipos'

export const FLAG_PETICAO_MODO = 'PETICAO_MODO' as const

export function normalizarPeticaoModo(
  raw: string | null | undefined,
): PeticaoModo {
  const v = String(raw || '')
    .trim()
    .toLowerCase()
  if (v === 'hibrido' || v === 'híbrido') return 'hibrido'
  return 'sonnet'
}

/** Lê offices.peticao_modo; fallback 'sonnet'. */
export async function resolverPeticaoModo(
  officeId: string | null | undefined,
): Promise<PeticaoModo> {
  if (!officeId) return PETICAO_MODO_PADRAO
  try {
    const admin = createAdminClient()
    const { data, error } = await admin
      .from('offices')
      .select('peticao_modo')
      .eq('id', officeId)
      .maybeSingle()
    if (error || !data) return PETICAO_MODO_PADRAO
    const row = data as { peticao_modo?: string | null }
    return normalizarPeticaoModo(row.peticao_modo)
  } catch {
    return PETICAO_MODO_PADRAO
  }
}

/** Ativa/desativa modo híbrido para um escritório (uso admin/SQL). */
export async function definirPeticaoModo(
  officeId: string,
  modo: PeticaoModo,
): Promise<{ ok: boolean; error: string | null }> {
  try {
    const admin = createAdminClient()
    const { error } = await admin
      .from('offices')
      .update({ peticao_modo: modo })
      .eq('id', officeId)
    if (error) return { ok: false, error: error.message }
    return { ok: true, error: null }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'erro ao definir modo',
    }
  }
}
