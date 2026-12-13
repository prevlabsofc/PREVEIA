/**
 * Bloqueio server-side: rota da função retorna 403 se desligada.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  chaveFuncaoPorRota,
  MSG_FUNCAO_DESATIVADA,
  type FuncaoChave,
} from './funcoes'
import { getFuncoesAtivas, isFuncaoAtiva } from './get-funcoes-ativas'

export async function requireFuncaoAtiva(
  supabase: SupabaseClient,
  opts: {
    userId: string
    officeId?: string | null
    chave?: FuncaoChave | string
    pathname?: string
  },
): Promise<{ ok: true } | { ok: false; response: Response }> {
  const chave =
    opts.chave ||
    (opts.pathname ? chaveFuncaoPorRota(opts.pathname) : null)
  if (!chave) return { ok: true }

  const { efetivo } = await getFuncoesAtivas(supabase, {
    userId: opts.userId,
    officeId: opts.officeId,
  })
  if (isFuncaoAtiva(efetivo, chave)) return { ok: true }

  return {
    ok: false,
    response: Response.json(
      { error: 'funcao_desativada', message: MSG_FUNCAO_DESATIVADA },
      { status: 403 },
    ),
  }
}
