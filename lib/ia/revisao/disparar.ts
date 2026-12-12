/**
 * Disparo da revisão pós-geração (fire-and-forget / after).
 * NÃO consome cota — só registra custo em ia_usage (acao: revisao).
 */

import Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient, tryCreateAdminClient } from '@/lib/supabase/admin'
import { registrarIaUsage } from '@/lib/ia/usage'
import { MODELO_AUX, MODELO_PETICAO } from '@/lib/ia/modelos'
import type { Database, Json } from '@/lib/supabase/database.types'
import {
  CHAVE_FORM_REVISAO,
  type PayloadFormRevisao,
  type ResultadoRevisaoPeticao,
} from './tipos'
import { orquestrarRevisaoPeticao, somarUsage } from './orquestrar'

type Client = SupabaseClient<Database>

export type OpcoesDisparoRevisao = {
  documentId: string
  texto: string
  formData?: Record<string, unknown> | null
  resumosAnexos?: string | null
  agentType?: string | null
  clientName?: string | null
  userId: string
  officeId?: string | null
  anthropic?: Anthropic
  client?: Client
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v)
}

/** Marca documento como em_revisao (soft-fail se trigger legado forçar revisado). */
export async function marcarDocumentoEmRevisao(
  documentId: string,
  client?: Client,
): Promise<void> {
  const sb = client ?? tryCreateAdminClient()
  if (!sb) return
  const { error } = await sb
    .from('documents')
    .update({ revisao_status: 'em_revisao' })
    .eq('id', documentId)
  if (error && !/revisao_status/i.test(error.message)) {
    console.warn('[revisao] marcar em_revisao:', error.message)
  }
}

async function persistirResultado(opts: {
  documentId: string
  formData: Record<string, unknown> | null | undefined
  resultado: ResultadoRevisaoPeticao
  client: Client
}): Promise<number> {
  const t0 = Date.now()
  const payload: PayloadFormRevisao = {
    pontos: opts.resultado.pontos,
    concluidaEm: new Date().toISOString(),
    timing: opts.resultado.timing,
    erroMensagem: opts.resultado.erroMensagem || null,
  }

  const baseForm = isRecord(opts.formData) ? { ...opts.formData } : {}
  baseForm[CHAVE_FORM_REVISAO] = payload

  const { error } = await opts.client
    .from('documents')
    .update({
      revisao_status: opts.resultado.status,
      revisao_pontos: opts.resultado.pontos as unknown as Json,
      form_data: baseForm as Json,
    })
    .eq('id', opts.documentId)

  if (error) {
    // Soft-fail: coluna revisao_pontos ainda não existe
    if (/revisao_pontos/i.test(error.message)) {
      const { error: err2 } = await opts.client
        .from('documents')
        .update({
          revisao_status: opts.resultado.status,
          form_data: baseForm as Json,
        })
        .eq('id', opts.documentId)
      if (err2) {
        console.error('[revisao] persist form_data:', err2.message)
      }
    } else if (/revisao_status/i.test(error.message)) {
      const { error: err3 } = await opts.client
        .from('documents')
        .update({ form_data: baseForm as Json })
        .eq('id', opts.documentId)
      if (err3) console.error('[revisao] persist só form:', err3.message)
    } else {
      console.error('[revisao] persist:', error.message)
    }
  }

  return Date.now() - t0
}

/**
 * Executa a revisão completa e persiste status + pontos.
 * Seguro para chamar via `after()` — não lança para o caller.
 */
export async function executarRevisaoDocumento(
  opts: OpcoesDisparoRevisao,
): Promise<ResultadoRevisaoPeticao | null> {
  const sb = opts.client ?? tryCreateAdminClient()
  if (!sb) {
    console.error('[revisao] sem admin client')
    return null
  }

  await marcarDocumentoEmRevisao(opts.documentId, sb)

  const anthropic =
    opts.anthropic ||
    new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || '' })

  if (!process.env.ANTHROPIC_API_KEY) {
    const falha: ResultadoRevisaoPeticao = {
      pontos: [],
      status: 'erro',
      erroMensagem: 'ANTHROPIC_API_KEY ausente',
      timing: {
        haikuMs: null,
        sonnetMs: null,
        citacoesMs: null,
        totalMs: 0,
        persistMs: null,
      },
      usageHaiku: {
        inputTokens: 0,
        outputTokens: 0,
        cacheCreationTokens: 0,
        cacheReadTokens: 0,
      },
      usageSonnet: {
        inputTokens: 0,
        outputTokens: 0,
        cacheCreationTokens: 0,
        cacheReadTokens: 0,
      },
    }
    await persistirResultado({
      documentId: opts.documentId,
      formData: opts.formData,
      resultado: falha,
      client: sb,
    })
    return falha
  }

  const resultado = await orquestrarRevisaoPeticao({
    anthropic,
    client: sb,
    input: {
      texto: opts.texto,
      formData: opts.formData,
      resumosAnexos: opts.resumosAnexos,
      agentType: opts.agentType,
      clientName: opts.clientName,
    },
  })

  const persistMs = await persistirResultado({
    documentId: opts.documentId,
    formData: opts.formData,
    resultado,
    client: sb,
  })
  resultado.timing.persistMs = persistMs

  const usageTotal = somarUsage(resultado.usageHaiku, resultado.usageSonnet)
  void registrarIaUsage({
    userId: opts.userId,
    officeId: opts.officeId ?? null,
    acao: 'revisao',
    modelo: `${MODELO_AUX}+${MODELO_PETICAO}`,
    ...usageTotal,
    documentId: opts.documentId,
    agentType: opts.agentType ?? null,
    meta: {
      naoConsomeCota: true,
      status: resultado.status,
      pontos: resultado.pontos.length,
      timing: resultado.timing,
      haikuTokens: resultado.usageHaiku,
      sonnetTokens: resultado.usageSonnet,
    },
  })

  console.log(
    '[revisao] TIMINGS',
    JSON.stringify({
      documentId: opts.documentId,
      status: resultado.status,
      pontos: resultado.pontos.length,
      ...resultado.timing,
    }),
  )

  return resultado
}

/**
 * Agenda revisão em segundo plano. Preferir `after` do Next quando disponível.
 */
export function dispararRevisaoEmBackground(opts: OpcoesDisparoRevisao): void {
  void executarRevisaoDocumento(opts).catch((err) => {
    console.error('[revisao] background falhou:', err)
    const sb = tryCreateAdminClient() ?? createAdminClient()
    void sb
      .from('documents')
      .update({ revisao_status: 'erro' })
      .eq('id', opts.documentId)
      .then(({ error }) => {
        if (error) console.error('[revisao] marcar erro:', error.message)
      })
  })
}
