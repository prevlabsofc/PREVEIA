/**
 * Message Batches API (Anthropic) — blog, newsletter, jurisprudência.
 * Processamento assíncrono com desconto; adequado a jobs não interativos.
 */

import Anthropic from '@anthropic-ai/sdk'
import { MODELO_RAPIDO, MODELO_PRINCIPAL } from '@/lib/ia/models'
import { registrarIaUsage } from '@/lib/ia/usage'

export type BatchRequestItem = {
  customId: string
  system?: string
  user: string
  maxTokens?: number
  modelo?: string
}

export type BatchCreateResult = {
  batchId: string
  requestCount: number
}

/**
 * Enfileira requests na Message Batches API.
 * Retorna o id do batch para polling posterior.
 */
export async function criarMessageBatch(
  items: BatchRequestItem[],
): Promise<BatchCreateResult> {
  if (!items.length) throw new Error('Batch vazio')
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

  const requests = items.map((item) => ({
    custom_id: item.customId,
    params: {
      model: item.modelo || MODELO_RAPIDO,
      max_tokens: item.maxTokens ?? 2500,
      ...(item.system
        ? {
            system: [
              {
                type: 'text' as const,
                text: item.system,
                cache_control: { type: 'ephemeral' as const },
              },
            ],
          }
        : {}),
      messages: [{ role: 'user' as const, content: item.user }],
    },
  }))

  const batch = await anthropic.messages.batches.create({ requests })
  return { batchId: batch.id, requestCount: requests.length }
}

export async function statusMessageBatch(batchId: string) {
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
  return anthropic.messages.batches.retrieve(batchId)
}

export type BatchResultItem = {
  customId: string
  text: string
  erro?: string
  model?: string
  inputTokens?: number
  outputTokens?: number
  cacheCreationTokens?: number
  cacheReadTokens?: number
}

/** Lê resultados de um batch encerrado (JSONL). */
export async function resultadosMessageBatch(batchId: string): Promise<BatchResultItem[]> {
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
  const stream = await anthropic.messages.batches.results(batchId)
  const out: BatchResultItem[] = []

  for await (const entry of stream) {
    const customId = entry.custom_id
    if (entry.result.type === 'succeeded') {
      const msg = entry.result.message
      const text = msg.content
        .filter((b) => b.type === 'text')
        .map((b) => ('text' in b ? b.text : ''))
        .join('')
      out.push({
        customId,
        text,
        model: msg.model,
        inputTokens: msg.usage?.input_tokens ?? 0,
        outputTokens: msg.usage?.output_tokens ?? 0,
        cacheCreationTokens: (msg.usage as { cache_creation_input_tokens?: number })
          ?.cache_creation_input_tokens,
        cacheReadTokens: (msg.usage as { cache_read_input_tokens?: number })
          ?.cache_read_input_tokens,
      })
    } else if (entry.result.type === 'errored') {
      const err =
        'error' in entry.result
          ? JSON.stringify(entry.result.error)
          : 'erro no batch'
      out.push({ customId, text: '', erro: err })
    }
  }
  return out
}

/**
 * Helper síncrono: se BATCH_IA_ENABLED=true, cria batch e retorna pending;
 * senão executa imediatamente (dev / fallback).
 */
export async function executarOuEnfileirar(opts: {
  acao: 'blog' | 'newsletter' | 'jurisprudencia'
  items: BatchRequestItem[]
  userId?: string | null
  officeId?: string | null
  forceSync?: boolean
}): Promise<
  | { mode: 'batch'; batchId: string }
  | { mode: 'sync'; results: Array<{ customId: string; text: string }> }
> {
  const useBatch =
    !opts.forceSync &&
    process.env.BATCH_IA_ENABLED === 'true' &&
    opts.items.length >= 1

  if (useBatch) {
    const { batchId } = await criarMessageBatch(opts.items)
    void registrarIaUsage({
      userId: opts.userId ?? null,
      officeId: opts.officeId,
      acao: opts.acao,
      modelo: opts.items[0]?.modelo || MODELO_RAPIDO,
      inputTokens: 0,
      outputTokens: 0,
      meta: { batchId, requestCount: opts.items.length, pending: true },
    })
    return { mode: 'batch', batchId }
  }

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
  const results: Array<{ customId: string; text: string }> = []

  for (const item of opts.items) {
    const modelo = item.modelo || MODELO_RAPIDO
    const res = await anthropic.messages.create({
      model: modelo,
      max_tokens: item.maxTokens ?? 2500,
      ...(item.system
        ? {
            system: [
              {
                type: 'text' as const,
                text: item.system,
                cache_control: { type: 'ephemeral' as const },
              },
            ],
          }
        : {}),
      messages: [{ role: 'user', content: item.user }],
    })
    const text = res.content
      .filter((b) => b.type === 'text')
      .map((b) => ('text' in b ? b.text : ''))
      .join('')
    results.push({ customId: item.customId, text })
    void registrarIaUsage({
      userId: opts.userId ?? null,
      officeId: opts.officeId,
      acao: opts.acao,
      modelo,
      inputTokens: res.usage?.input_tokens ?? 0,
      outputTokens: res.usage?.output_tokens ?? 0,
      cacheCreationTokens: (res.usage as { cache_creation_input_tokens?: number })
        ?.cache_creation_input_tokens,
      cacheReadTokens: (res.usage as { cache_read_input_tokens?: number })
        ?.cache_read_input_tokens,
      meta: { customId: item.customId, sync: true },
    })
  }

  return { mode: 'sync', results }
}

/** Modelo sugerido para blog (texto longo). */
export const MODELO_BLOG = MODELO_PRINCIPAL
