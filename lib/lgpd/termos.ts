import type { SupabaseClient } from '@supabase/supabase-js'
import { asDbPatch } from '@/lib/supabase/as-db-patch'
import { TERMOS_VERSAO_ATUAL } from '@/lib/lgpd/constantes'

export { TERMOS_VERSAO_ATUAL }

export type AceiteTermosPayload = {
  versao: string
  aceitoEm: string
  ip: string | null
}

/**
 * Persiste aceite de Termos/Privacidade em `lawyers`.
 * Soft-fail se colunas ainda não existirem (migration U pendente).
 */
export async function registrarAceiteTermos(
  db: SupabaseClient,
  lawyerId: string,
  opts: { ip?: string | null; versao?: string },
): Promise<{ ok: boolean; migrationPendente?: boolean; erro?: string }> {
  const versao = opts.versao || TERMOS_VERSAO_ATUAL
  const payload = {
    termos_versao: versao,
    termos_aceito_em: new Date().toISOString(),
    termos_aceito_ip: opts.ip || null,
  }

  const { error } = await db
    .from('lawyers')
    .update(asDbPatch<'lawyers'>(payload))
    .eq('id', lawyerId)

  if (error) {
    if (
      /termos_versao|termos_aceito|does not exist|schema cache|Could not find/i.test(
        error.message,
      )
    ) {
      return { ok: false, migrationPendente: true, erro: error.message }
    }
    return { ok: false, erro: error.message }
  }

  return { ok: true }
}

export function montarAceiteParaInsert(opts: {
  ip?: string | null
  versao?: string
}): Record<string, string | null> {
  return {
    termos_versao: opts.versao || TERMOS_VERSAO_ATUAL,
    termos_aceito_em: new Date().toISOString(),
    termos_aceito_ip: opts.ip || null,
  }
}
