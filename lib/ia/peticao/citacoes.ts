/**
 * Citações: usa lib/base-juridica (verificarCitacoes).
 * Citação fora da base dispara o aviso do Prompt K.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  verificarCitacoes,
  type CitacaoVerificacao,
} from '@/lib/base-juridica'
import type { Database } from '@/lib/supabase/database.types'

/** Espelha `components/AvisoCitacao.TEXTO_AVISO_CITACAO` (Prompt K). */
export const AVISO_CITACAO_PROMPT_K =
  '⚠️ Verifique esta citação na fonte oficial antes de usar — IAs podem cometer erros em referências jurídicas específicas.'

type Client = SupabaseClient<Database>

export type ResultadoCitacoesPeticao = {
  citacoes: CitacaoVerificacao[]
  foraDaBase: CitacaoVerificacao[]
  avisos: string[]
  error: string | null
}

export async function verificarCitacoesPeticao(
  texto: string,
  opts?: { client?: Client },
): Promise<ResultadoCitacoesPeticao> {
  const { citacoes, error } = await verificarCitacoes(texto, {
    client: opts?.client,
  })
  const foraDaBase = citacoes.filter((c) => !c.verificada)
  const avisos =
    foraDaBase.length > 0
      ? [
          AVISO_CITACAO_PROMPT_K,
          ...foraDaBase.map(
            (c) => `Citação fora da base vigente: "${c.texto}"`,
          ),
        ]
      : []
  return { citacoes, foraDaBase, avisos, error }
}
