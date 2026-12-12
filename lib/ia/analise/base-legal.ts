/**
 * Carrega itens vigentes da base jurídica para o system prompt (cacheável).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { itensVigentes, type BaseJuridicaItem } from '@/lib/base-juridica'
import type { Database } from '@/lib/supabase/database.types'

type Client = SupabaseClient<Database>

const MAX_ITENS = 120
const MAX_CHARS = 14_000

/** Texto estável para cache de instruções (só vigentes). */
export function formatarBaseLegalParaPrompt(itens: BaseJuridicaItem[]): string {
  if (!itens.length) {
    return 'BASE JURÍDICA VIGENTE: (vazia — não cite artigos/súmulas/temas inventados; diga que a base não tem o item).'
  }
  const linhas: string[] = ['BASE JURÍDICA VIGENTE (cite APENAS o que estiver abaixo):']
  let chars = linhas[0].length
  let n = 0
  for (const item of itens) {
    if (n >= MAX_ITENS) break
    const ementa = item.ementa ? ` — ${item.ementa.slice(0, 180)}` : ''
    const linha = `- [${item.tipo}] ${item.identificador}${ementa}`
    if (chars + linha.length + 1 > MAX_CHARS) break
    linhas.push(linha)
    chars += linha.length + 1
    n += 1
  }
  return linhas.join('\n')
}

export async function carregarBaseLegalVigente(opts?: {
  client?: Client
}): Promise<{ texto: string; itens: BaseJuridicaItem[]; error: string | null }> {
  const { itens, error } = await itensVigentes({
    client: opts?.client,
    limit: 500,
  })
  return {
    texto: formatarBaseLegalParaPrompt(itens),
    itens,
    error,
  }
}

/** Instruções fixas cacheáveis da análise (sem dados do caso). */
export const INSTRUCOES_FIXAS_ANALISE = `Você é especialista em Direito Previdenciário brasileiro (Lei 8.213/1991, EC 103/2019, RPS).

REGRAS OBRIGATÓRIAS:
1. NÃO recalcule tempo, carência, idade, valores ou atrasados — use EXCLUSIVAMENTE o bloco "NÚMEROS CALCULADOS POR CÓDIGO".
2. Cite legislação/jurisprudência SOMENTE se estiver na BASE JURÍDICA VIGENTE fornecida. Se faltar o item, diga que não há citação verificada na base.
3. Não invente súmulas, temas, artigos ou percentuais de êxito.
4. Seja técnico, denso e em português brasileiro. Sem markdown de código.
5. Não invente fatos ausentes dos dados do caso.`
