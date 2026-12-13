/**
 * Registro de uso de IA (tokens + custo US$/R$) para o painel Admin.
 * Insert via service role — NÃO bloqueia a resposta (fire-and-forget).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { estimarCustoBrl, estimarCustoUsd } from '@/lib/ia/modelos'
import { precoMensalDoPlano } from '@/lib/planos/limites'

export type IaAcao =
  | 'peticao'
  | 'peticao_trecho'
  | 'peticao_hibrida'
  | 'contrato'
  | 'contrato_ia'
  | 'procuracao'
  | 'procuracao_ia'
  | 'chat'
  | 'chat_resumo'
  | 'assistente_peticao'
  | 'anexo'
  | 'extracao_pdf'
  | 'titulo'
  | 'newsletter'
  | 'blog'
  | 'jurisprudencia'
  | 'agente_custom'
  | 'analise_previdenciaria'
  | 'analise'
  | 'revisao'
  | 'revisao_conteudo'
  | 'outro'

export type IaUsageInput = {
  userId: string | null
  officeId?: string | null
  acao: IaAcao | string
  modelo: string
  inputTokens?: number
  outputTokens?: number
  cacheCreationTokens?: number
  cacheReadTokens?: number
  documentId?: string | null
  agentType?: string | null
  meta?: Record<string, unknown> | null
}

function adminClient(): SupabaseClient | null {
  return tryCreateAdminClient()
}

export async function registrarIaUsage(input: IaUsageInput): Promise<void> {
  try {
    const supabase = adminClient()
    if (!supabase) return

    const inputTokens = input.inputTokens ?? 0
    const outputTokens = input.outputTokens ?? 0
    const cacheCreationTokens = input.cacheCreationTokens ?? 0
    const cacheReadTokens = input.cacheReadTokens ?? 0
    const custoOpts = {
      modelo: input.modelo,
      inputTokens,
      outputTokens,
      cacheCreationTokens,
      cacheReadTokens,
    }
    const custoUsd = estimarCustoUsd(custoOpts)
    const custoBrl = estimarCustoBrl(custoOpts)

    const { error } = await supabase.from('ia_usage').insert({
      user_id: input.userId,
      office_id: input.officeId ?? null,
      acao: input.acao,
      modelo: input.modelo,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      cache_creation_tokens: cacheCreationTokens,
      cache_read_tokens: cacheReadTokens,
      custo_usd: custoUsd,
      custo_brl: custoBrl,
      document_id: input.documentId ?? null,
      agent_type: input.agentType ?? null,
      meta: input.meta ?? {},
    })
    if (error) {
      // Soft-fail se coluna custo_usd ainda não existir: tenta sem ela
      if (/custo_usd/i.test(error.message)) {
        const retry = await supabase.from('ia_usage').insert({
          user_id: input.userId,
          office_id: input.officeId ?? null,
          acao: input.acao,
          modelo: input.modelo,
          input_tokens: inputTokens,
          output_tokens: outputTokens,
          cache_creation_tokens: cacheCreationTokens,
          cache_read_tokens: cacheReadTokens,
          custo_brl: custoBrl,
          document_id: input.documentId ?? null,
          agent_type: input.agentType ?? null,
          meta: { ...(input.meta ?? {}), custo_usd: custoUsd },
        })
        if (retry.error) {
          console.error('[ia_usage] insert falhou:', retry.error.message, retry.error.code)
        }
        return
      }
      console.error('[ia_usage] insert falhou:', error.message, error.code)
    }
  } catch (err) {
    console.error('[ia_usage] erro:', err)
  }
}

export function usageDeRespostaAnthropic(usage: {
  input_tokens?: number | null
  output_tokens?: number | null
  cache_creation_input_tokens?: number | null
  cache_read_input_tokens?: number | null
} | null | undefined) {
  return {
    inputTokens: usage?.input_tokens ?? 0,
    outputTokens: usage?.output_tokens ?? 0,
    cacheCreationTokens: usage?.cache_creation_input_tokens ?? 0,
    cacheReadTokens: usage?.cache_read_input_tokens ?? 0,
  }
}

/** @deprecated Preferir precoMensalDoPlano em lib/planos/limites.ts */
export const PRECO_PLANO_BRL: Record<string, number> = {
  trial: 0,
  starter: 97,
  plus: 210,
  premium: 379,
  enterprise: 997,
}

export function precoPlanoBrl(plan: string | null | undefined): number {
  return precoMensalDoPlano(plan)
}
