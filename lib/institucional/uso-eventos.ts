/**
 * Registro de uso do Institucional (sem PII de cliente) — relatórios agente C.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { UsoEventoInput } from '@/lib/institucional/tipos'
import { isUndefinedColumnError } from '@/lib/supabase/query-errors'

type Client = SupabaseClient<Database>

export async function registrarUsoEvento(
  supabase: Client,
  input: UsoEventoInput,
): Promise<void> {
  try {
    const { error } = await supabase.from('uso_eventos').insert({
      office_id: input.office_id ?? null,
      user_id: input.user_id ?? null,
      recurso: input.recurso,
      acao: input.acao,
      item_id: input.item_id ?? null,
    })
    if (error && !isUndefinedColumnError(error) && error.code !== '42P01') {
      // Tabela ainda não migrada ou RLS: não quebrar UX
      console.warn('[uso_eventos]', error.message)
    }
  } catch (e) {
    console.warn('[uso_eventos]', e instanceof Error ? e.message : e)
  }
}
