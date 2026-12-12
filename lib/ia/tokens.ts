/**
 * Contagem de tokens (API Anthropic) + estimativa local rápida.
 */

import type Anthropic from '@anthropic-ai/sdk'
import { MODELO_CHAT } from '@/lib/ia/modelos'

/** Heurística PT-BR: ~4 caracteres por token. */
export function estimarTokensTexto(texto: string): number {
  if (!texto) return 0
  return Math.ceil(texto.length / 4)
}

export function estimarTokensMensagens(
  messages: Array<{ role: string; content: string }>,
): number {
  let total = 0
  for (const m of messages) {
    total += 4 // overhead por mensagem
    total += estimarTokensTexto(String(m.content || ''))
  }
  return total
}

export async function contarTokensAnthropic(opts: {
  anthropic: Anthropic
  model?: string
  system?: string | Anthropic.TextBlockParam[]
  messages: Anthropic.MessageParam[]
  tools?: Anthropic.Tool[]
}): Promise<number | null> {
  try {
    const body: Anthropic.MessageCountTokensParams = {
      model: opts.model || MODELO_CHAT,
      messages: opts.messages,
    }
    if (opts.system) body.system = opts.system
    if (opts.tools?.length) {
      body.tools = opts.tools as Anthropic.MessageCountTokensParams['tools']
    }
    const res = await opts.anthropic.messages.countTokens(body)
    return typeof res.input_tokens === 'number' ? res.input_tokens : null
  } catch (err) {
    console.warn('[tokens] countTokens falhou, usando estimativa:', err)
    return null
  }
}

/** Conta via API; se falhar, estima pelo texto. */
export async function contarOuEstimarTokens(opts: {
  anthropic?: Anthropic
  model?: string
  system?: string | Anthropic.TextBlockParam[]
  messages: Anthropic.MessageParam[]
  tools?: Anthropic.Tool[]
  fallbackTextos?: string[]
}): Promise<{ tokens: number; fonte: 'api' | 'estimativa' }> {
  if (opts.anthropic) {
    const api = await contarTokensAnthropic({
      anthropic: opts.anthropic,
      model: opts.model,
      system: opts.system,
      messages: opts.messages,
      tools: opts.tools,
    })
    if (api != null) return { tokens: api, fonte: 'api' }
  }

  let texto = ''
  if (typeof opts.system === 'string') texto += opts.system
  else if (Array.isArray(opts.system)) {
    for (const b of opts.system) {
      if (b.type === 'text') texto += b.text
    }
  }
  for (const m of opts.messages) {
    if (typeof m.content === 'string') texto += m.content
    else if (Array.isArray(m.content)) {
      for (const b of m.content) {
        if (b && typeof b === 'object' && 'type' in b && b.type === 'text' && 'text' in b) {
          texto += String((b as { text: string }).text || '')
        }
      }
    }
  }
  for (const t of opts.fallbackTextos || []) texto += t
  return { tokens: estimarTokensTexto(texto), fonte: 'estimativa' }
}

/** Divide texto longo em partes ~N tokens (via chars). */
export function dividirTextoEmPartes(
  texto: string,
  charsPorParte: number,
): string[] {
  if (!texto) return []
  if (texto.length <= charsPorParte) return [texto]
  const partes: string[] = []
  let i = 0
  while (i < texto.length) {
    let fim = Math.min(i + charsPorParte, texto.length)
    if (fim < texto.length) {
      const corte = texto.lastIndexOf('\n', fim)
      if (corte > i + charsPorParte * 0.5) fim = corte
    }
    partes.push(texto.slice(i, fim))
    i = fim
  }
  return partes
}
