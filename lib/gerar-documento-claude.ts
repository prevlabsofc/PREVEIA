/**
 * Geração Claude com streaming, prompt caching, medição de latência
 * e continuação se stop_reason=max_tokens.
 */

import Anthropic from '@anthropic-ai/sdk'
import {
  ERRO_GERACAO_INTERROMPIDA,
  canonicalizarMarcadoresSm,
  validarCompletudeSmRural,
} from '@/lib/peticao-sm-rural'

/** Teto alinhado ao tamanho real de uma petição completa (~8–12k tokens de saída). */
export const MAX_TOKENS_PETICAO = 16000

/** Modelo principal da redação — não alterar sem confirmação. */
export const MODELO_PRINCIPAL = 'claude-sonnet-4-6'

/** Modelo rápido para tarefas auxiliares (título, extração, resumo). */
export const MODELO_RAPIDO = 'claude-haiku-4-5-20251001'

export type SystemPromptInput =
  | string
  | Anthropic.TextBlockParam[]

export type GeracaoTiming = {
  ttftMs: number | null
  totalIaMs: number
  inputTokens: number
  outputTokens: number
  cacheCreationTokens: number
  cacheReadTokens: number
  continuacoes: number
}

function nowMs() {
  return typeof performance !== 'undefined' && performance.now
    ? performance.now()
    : Date.now()
}

function asSystemBlocks(system: SystemPromptInput): Anthropic.TextBlockParam[] {
  if (typeof system === 'string') {
    return [
      {
        type: 'text',
        text: system,
        cache_control: { type: 'ephemeral' },
      },
    ]
  }
  return system
}

async function streamOnce(
  anthropic: Anthropic,
  opts: {
    system: SystemPromptInput
    messages: Anthropic.MessageParam[]
    max_tokens: number
    onDelta?: (text: string) => void
    label?: string
  },
): Promise<{
  text: string
  stop_reason: string | null
  usage: {
    input_tokens: number
    output_tokens: number
    cache_creation_input_tokens: number
    cache_read_input_tokens: number
  }
  ttftMs: number | null
  totalMs: number
}> {
  const label = opts.label || 'stream'
  const t0 = nowMs()
  let ttftMs: number | null = null
  let text = ''

  console.time(`[GERAR_DOCUMENTO][IA] ${label}`)

  const stream = anthropic.messages.stream({
    model: MODELO_PRINCIPAL,
    max_tokens: opts.max_tokens,
    system: asSystemBlocks(opts.system),
    messages: opts.messages,
  })

  stream.on('text', (delta: string) => {
    if (ttftMs == null) {
      ttftMs = Math.round(nowMs() - t0)
      console.log(
        `[GERAR_DOCUMENTO][IA] ${label} TTFT (até 1º token): ${ttftMs}ms`,
      )
    }
    text += delta
    opts.onDelta?.(delta)
  })

  const final = await stream.finalMessage()
  const totalMs = Math.round(nowMs() - t0)
  console.timeEnd(`[GERAR_DOCUMENTO][IA] ${label}`)

  if (!text && Array.isArray(final.content)) {
    text = final.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('')
    if (text) {
      if (ttftMs == null) ttftMs = totalMs
      opts.onDelta?.(text)
    }
  }

  const stop_reason = (final.stop_reason as string | null) ?? null
  const usageRaw = final.usage as {
    input_tokens?: number
    output_tokens?: number
    cache_creation_input_tokens?: number
    cache_read_input_tokens?: number
  }
  const usage = {
    input_tokens: usageRaw?.input_tokens ?? 0,
    output_tokens: usageRaw?.output_tokens ?? 0,
    cache_creation_input_tokens: usageRaw?.cache_creation_input_tokens ?? 0,
    cache_read_input_tokens: usageRaw?.cache_read_input_tokens ?? 0,
  }

  console.log(
    `[GERAR_DOCUMENTO][IA] ${label} stop=${stop_reason} total=${totalMs}ms ttft=${ttftMs ?? 'n/a'}ms ` +
      `in=${usage.input_tokens} out=${usage.output_tokens} ` +
      `cache_write=${usage.cache_creation_input_tokens} cache_read=${usage.cache_read_input_tokens}`,
  )

  return { text, stop_reason, usage, ttftMs, totalMs }
}

/** Continua se a geração parou por max_tokens (até maxContinues vezes). */
async function gerarComContinuacao(
  anthropic: Anthropic,
  system: SystemPromptInput,
  userContent: string,
  onDelta?: (text: string) => void,
  maxContinues = 2,
): Promise<{ text: string; timing: GeracaoTiming }> {
  let full = ''
  const messages: Anthropic.MessageParam[] = [
    { role: 'user', content: userContent },
  ]

  let ttftMs: number | null = null
  let totalIaMs = 0
  let inputTokens = 0
  let outputTokens = 0
  let cacheCreationTokens = 0
  let cacheReadTokens = 0
  let continuacoes = 0

  for (let attempt = 0; attempt <= maxContinues; attempt++) {
    const { text, stop_reason, usage, ttftMs: t, totalMs } = await streamOnce(
      anthropic,
      {
        system,
        messages,
        max_tokens: MAX_TOKENS_PETICAO,
        onDelta,
        label: attempt === 0 ? 'peticao' : `continuacao_${attempt}`,
      },
    )
    full += text
    totalIaMs += totalMs
    inputTokens += usage.input_tokens
    outputTokens += usage.output_tokens
    cacheCreationTokens += usage.cache_creation_input_tokens
    cacheReadTokens += usage.cache_read_input_tokens
    if (ttftMs == null && t != null) ttftMs = t

    if (stop_reason !== 'max_tokens') {
      return {
        text: full,
        timing: {
          ttftMs,
          totalIaMs,
          inputTokens,
          outputTokens,
          cacheCreationTokens,
          cacheReadTokens,
          continuacoes,
        },
      }
    }

    continuacoes += 1
    console.warn(
      `[GERAR_DOCUMENTO] Truncado por max_tokens (tentativa ${attempt + 1}). Continuando…`,
    )
    messages.push({ role: 'assistant', content: text })
    messages.push({
      role: 'user',
      content:
        'Continue EXATAMENTE de onde parou, sem repetir o que já escreveu. Mantenha os marcadores <<<SECAO>>> e feche todos os blocos abertos.',
    })
  }

  throw new Error(ERRO_GERACAO_INTERROMPIDA)
}

/**
 * Gera petição SM rural em UMA chamada (com continuação se necessário).
 * Antes: 5 blocos sequenciais (= 5× TTFT). Agora: 1 chamada principal.
 */
export async function gerarPeticaoSmRural(
  anthropic: Anthropic,
  systemPrompt: SystemPromptInput,
  formDataJson: string,
  onDelta?: (text: string) => void,
): Promise<{ text: string; timing: GeracaoTiming }> {
  const t0 = nowMs()
  console.time('[GERAR_DOCUMENTO][SM] geracao_unica')

  const userContent = `${formDataJson}

---
Gere a PETIÇÃO INICIAL COMPLETA de salário-maternidade rural agora.
Comece com <<<SM_RURAL_V2>>> e preencha TODOS os marcadores do system prompt até <<<END_PLANILHA>>>, sem cortar seções.
Não peça confirmação — redija a peça completa de uma vez.`

  const { text, timing } = await gerarComContinuacao(
    anthropic,
    systemPrompt,
    userContent,
    onDelta,
  )

  let acumulado = canonicalizarMarcadoresSm(text)
  const validacao = validarCompletudeSmRural(acumulado)
  if (!validacao.ok) {
    console.error('[GERAR_DOCUMENTO][SM] validação falhou:', validacao.motivo)
    throw new Error(validacao.motivo)
  }

  console.timeEnd('[GERAR_DOCUMENTO][SM] geracao_unica')
  console.log(
    `[GERAR_DOCUMENTO][SM] wall=${Math.round(nowMs() - t0)}ms ttft=${timing.ttftMs ?? 'n/a'}ms ia=${timing.totalIaMs}ms`,
  )

  return { text: acumulado, timing }
}

/** @deprecated Use gerarPeticaoSmRural — mantido só por compatibilidade de imports. */
export async function gerarPeticaoSmRuralEmBlocos(
  anthropic: Anthropic,
  systemPrompt: string,
  formDataJson: string,
  onDelta?: (text: string) => void,
): Promise<string> {
  const { text } = await gerarPeticaoSmRural(
    anthropic,
    systemPrompt,
    formDataJson,
    onDelta,
  )
  return text
}

/** Geração genérica (não SM) com continuação automática. */
export async function gerarDocumentoComContinuacao(
  anthropic: Anthropic,
  systemPrompt: SystemPromptInput,
  formDataJson: string,
  onDelta?: (text: string) => void,
): Promise<{ text: string; timing: GeracaoTiming }> {
  return gerarComContinuacao(anthropic, systemPrompt, formDataJson, onDelta)
}

/** Título curto via Haiku — roda em paralelo à redação, sem bloquear o stream. */
export async function gerarTituloPeticaoHaiku(
  anthropic: Anthropic,
  opts: { agentType: string; nomeCliente: string; motivo?: string },
): Promise<string> {
  const t0 = nowMs()
  console.time('[GERAR_DOCUMENTO][Haiku] titulo')
  try {
    const res = await anthropic.messages.create({
      model: MODELO_RAPIDO,
      max_tokens: 40,
      messages: [
        {
          role: 'user',
          content: `Gere um título curto (máx. 8 palavras) para um documento jurídico.
Tipo: ${opts.agentType}
Cliente: ${opts.nomeCliente || 'não informado'}
Motivo/contexto: ${(opts.motivo || '').slice(0, 200) || 'n/a'}
Responda só com o título, sem aspas.`,
        },
      ],
    })
    const bruto =
      res.content[0]?.type === 'text' ? res.content[0].text.trim() : ''
    const titulo = bruto.split('\n')[0].replace(/^["']|["']$/g, '').trim()
    console.timeEnd('[GERAR_DOCUMENTO][Haiku] titulo')
    console.log(
      `[GERAR_DOCUMENTO][Haiku] titulo em ${Math.round(nowMs() - t0)}ms → ${titulo || '(fallback)'}`,
    )
    return titulo || ''
  } catch (err) {
    console.timeEnd('[GERAR_DOCUMENTO][Haiku] titulo')
    console.warn('[GERAR_DOCUMENTO][Haiku] titulo falhou:', err)
    return ''
  }
}

/** Monta system blocks com cache no template estável. */
export function montarSystemComCache(parts: {
  cacheable: string
  dynamic: string
}): Anthropic.TextBlockParam[] {
  const blocks: Anthropic.TextBlockParam[] = [
    {
      type: 'text',
      text: parts.cacheable,
      cache_control: { type: 'ephemeral' },
    },
  ]
  if (parts.dynamic.trim()) {
    blocks.push({ type: 'text', text: parts.dynamic })
  }
  return blocks
}
