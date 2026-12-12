/**
 * Orquestra Haiku + Sonnet em paralelo + checagem determinística de citações.
 */

import Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import { itensVigentes, verificarCitacoes } from '@/lib/base-juridica'
import type { Database } from '@/lib/supabase/database.types'
import { deduplicarPontos, ordenarPorGravidade } from './parse'
import { revisarComHaiku } from './haiku'
import { revisarComSonnet } from './sonnet'
import type {
  InputRevisaoPeticao,
  PontoAtencaoRevisao,
  ResultadoRevisaoPeticao,
  UsageTokens,
} from './tipos'

type Client = SupabaseClient<Database>

const USAGE_ZERO: UsageTokens = {
  inputTokens: 0,
  outputTokens: 0,
  cacheCreationTokens: 0,
  cacheReadTokens: 0,
}

function somarUsage(a: UsageTokens, b: UsageTokens): UsageTokens {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheCreationTokens: a.cacheCreationTokens + b.cacheCreationTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
  }
}

async function pontosCitacoesDeterministicos(
  texto: string,
  client?: Client,
): Promise<{ pontos: PontoAtencaoRevisao[]; ms: number }> {
  const t0 = Date.now()
  try {
    const { citacoes, error } = await verificarCitacoes(texto, { client })
    if (error) {
      return { pontos: [], ms: Date.now() - t0 }
    }
    const fora = citacoes.filter((c) => !c.verificada)
    const pontos: PontoAtencaoRevisao[] = fora.map((c, i) => ({
      id: `sistema-citacao-${i}-${c.identificadorNorm.slice(0, 20)}`,
      gravidade: 'alta' as const,
      trecho: c.texto,
      problema: `Citação não encontrada como vigente na base jurídica: "${c.texto}".`,
      sugestao:
        'Confira na fonte oficial ou substitua por item cadastrado como vigente na base.',
      fonte: 'sistema' as const,
      categoria: 'citacao',
    }))
    return { pontos, ms: Date.now() - t0 }
  } catch {
    return { pontos: [], ms: Date.now() - t0 }
  }
}

export async function orquestrarRevisaoPeticao(opts: {
  anthropic: Anthropic
  input: InputRevisaoPeticao
  client?: Client
}): Promise<ResultadoRevisaoPeticao> {
  const t0 = Date.now()
  let basesPermitidas = opts.input.basesPermitidas

  if (!basesPermitidas && opts.client) {
    try {
      const vigentes = await itensVigentes({ client: opts.client, limit: 200 })
      basesPermitidas = vigentes.itens.map((i) => `- ${i.identificador}`).join('\n')
    } catch {
      basesPermitidas = null
    }
  }

  const input: InputRevisaoPeticao = {
    ...opts.input,
    basesPermitidas: basesPermitidas || opts.input.basesPermitidas,
  }

  try {
    const [haiku, sonnet, cit] = await Promise.all([
      revisarComHaiku({ anthropic: opts.anthropic, input }),
      revisarComSonnet({ anthropic: opts.anthropic, input }),
      pontosCitacoesDeterministicos(input.texto, opts.client),
    ])

    const pontos = ordenarPorGravidade(
      deduplicarPontos([...haiku.pontos, ...sonnet.pontos, ...cit.pontos]),
    )

    return {
      pontos,
      status: 'revisado',
      erroMensagem: null,
      timing: {
        haikuMs: haiku.ms,
        sonnetMs: sonnet.ms,
        citacoesMs: cit.ms,
        totalMs: Date.now() - t0,
        persistMs: null,
      },
      usageHaiku: haiku.usage,
      usageSonnet: sonnet.usage,
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Falha na revisão IA'
    return {
      pontos: [],
      status: 'erro',
      erroMensagem: msg,
      timing: {
        haikuMs: null,
        sonnetMs: null,
        citacoesMs: null,
        totalMs: Date.now() - t0,
        persistMs: null,
      },
      usageHaiku: USAGE_ZERO,
      usageSonnet: USAGE_ZERO,
    }
  }
}

export { somarUsage, USAGE_ZERO }
