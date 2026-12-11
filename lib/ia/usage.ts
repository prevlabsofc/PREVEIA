/**
 * Registro de uso de IA (tokens + custo R$) para o painel Admin.
 * Insert via service role — RLS restringe leitura a super admin / próprio usuário.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { estimarCustoBrl } from '@/lib/ia/models'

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
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient(url, key)
}

export async function registrarIaUsage(input: IaUsageInput): Promise<void> {
  try {
    const supabase = adminClient()
    if (!supabase) return

    const inputTokens = input.inputTokens ?? 0
    const outputTokens = input.outputTokens ?? 0
    const cacheCreationTokens = input.cacheCreationTokens ?? 0
    const cacheReadTokens = input.cacheReadTokens ?? 0
    const custoBrl = estimarCustoBrl({
      modelo: input.modelo,
      inputTokens,
      outputTokens,
      cacheCreationTokens,
      cacheReadTokens,
    })

    const { error } = await supabase.from('ia_usage').insert({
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
      meta: input.meta ?? {},
    })
    if (error) {
      console.warn('[ia_usage] insert falhou:', error.message)
    }
  } catch (err) {
    console.warn('[ia_usage] erro:', err)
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

/** Preço mensal estimado do plano (R$) — alinhado ao Admin. */
export const PRECO_PLANO_BRL: Record<string, number> = {
  trial: 0,
  starter: 97,
  plus: 197,
  premium: 397,
  enterprise: 797,
}

export function precoPlanoBrl(plan: string | null | undefined): number {
  const key = String(plan || 'trial').toLowerCase()
  return PRECO_PLANO_BRL[key] ?? 0
}
