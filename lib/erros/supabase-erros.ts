/**
 * Captura erros do cliente Supabase (respostas com error, RLS, rede).
 */

import { emitirAvisoErro } from '@/lib/erros/bus'
import { classificarErroSupabase } from '@/lib/erros/classificar'
import { obterVersaoApp } from '@/lib/erros/contexto'
import { registrarErroAutomatico } from '@/lib/erros/registrar'
import { MarpleErro, type RelatorioErro } from '@/lib/erros/tipos'

export type SupabaseErrorLike = {
  message?: string | null
  code?: string | null
  details?: string | null
  hint?: string | null
  status?: number | null
} | null

export type TratarSupabaseOpts = {
  avisar?: boolean
  onRetry?: () => void
  semRegistroAuto?: boolean
}

/**
 * Se houver error do Supabase, classifica, avisa e devolve RelatorioErro.
 * Retorna null se não houver erro.
 */
export function tratarErroSupabase(
  error: SupabaseErrorLike,
  opts: TratarSupabaseOpts = {},
): RelatorioErro | null {
  if (!error || (!error.message && !error.code)) return null

  const relatorio = classificarErroSupabase(error)
  void obterVersaoApp().then((v) => {
    if (v) relatorio.versaoApp = v
  })

  if (!opts.semRegistroAuto) {
    void registrarErroAutomatico(relatorio)
  }

  if (opts.avisar !== false) {
    emitirAvisoErro({
      relatorio,
      modo: 'toast',
      onRetry: opts.onRetry,
    })
  }

  return relatorio
}

/** Como tratarErroSupabase, mas lança MarpleErro. */
export function lancarSeErroSupabase(
  error: SupabaseErrorLike,
  opts: TratarSupabaseOpts = {},
): void {
  const relatorio = tratarErroSupabase(error, opts)
  if (relatorio) throw new MarpleErro(relatorio)
}

/**
 * Wrapper de resultado `{ data, error }` do Supabase.
 * Em erro: avisa e lança MarpleErro.
 */
export function unwrapSupabase<T>(
  result: { data: T; error: SupabaseErrorLike },
  opts?: TratarSupabaseOpts,
): T {
  lancarSeErroSupabase(result.error, opts)
  return result.data
}
