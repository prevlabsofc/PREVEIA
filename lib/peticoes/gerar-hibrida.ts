/**
 * Geração híbrida: blocos fixos locais + Claude só nos 3 blocos variáveis.
 */

import Anthropic from '@anthropic-ai/sdk'
import { AGENT_SM_RURAL } from '@/lib/peticao-sm-rural'
import {
  ehContratoDocumento,
  ehProcuracaoDocumento,
} from '@/lib/contrato-honorarios'
import { MODELO_PRINCIPAL } from '@/lib/ia/models'
import { montarSystemComCache1h, headersCacheEstendido } from '@/lib/ia/cache'
import {
  registrarIaUsage,
  usageDeRespostaAnthropic,
} from '@/lib/ia/usage'
import type { GeracaoTiming } from '@/lib/gerar-documento-claude'
import {
  montarBlocosFixosPreenchidos,
  montarPeticaoHibrida,
  parseBlocosVariaveisIa,
  promptParaBlocosVariaveis,
} from '@/lib/peticoes/hibrida-generica'

export const MAX_TOKENS_BLOCOS_VARIAVEIS = 2500

export function agenteUsaPeticaoHibrida(agentType: string): boolean {
  if (!agentType || agentType === 'peticao') return true
  if (agentType === AGENT_SM_RURAL) return false
  if (ehContratoDocumento(agentType) || ehProcuracaoDocumento(agentType)) {
    return false
  }
  return true
}

function emitirEmFatias(text: string, onDelta?: (t: string) => void) {
  if (!onDelta) return
  const size = 600
  for (let i = 0; i < text.length; i += size) {
    onDelta(text.slice(i, i + size))
  }
}

export async function gerarPeticaoHibrida(opts: {
  anthropic: Anthropic
  agentType: string
  formData: Record<string, unknown>
  lawyer: Record<string, unknown>
  clientName: string
  formJson: string
  userId: string
  officeId?: string | null
  onDelta?: (text: string) => void
}): Promise<{ text: string; timing: GeracaoTiming }> {
  const t0 =
    typeof performance !== 'undefined' && performance.now
      ? performance.now()
      : Date.now()

  const fixed = montarBlocosFixosPreenchidos({
    formData: opts.formData,
    lawyer: opts.lawyer,
    clientName: opts.clientName,
    agentType: opts.agentType,
  })

  const motivo = String(
    opts.formData.motivo_inss ||
      opts.formData.motivo_indeferimento ||
      opts.formData.contexto ||
      '',
  )
  const { system, user } = promptParaBlocosVariaveis({
    agentType: opts.agentType,
    tituloAcao: String(opts.formData.titulo_acao || opts.formData.tipo_acao || ''),
    motivo,
    formJson: opts.formJson,
  })

  const systemBlocks = montarSystemComCache1h(system)

  const ttftStart = t0
  let ttftMs: number | null = null

  const result = await opts.anthropic.messages.create(
    {
      model: MODELO_PRINCIPAL,
      max_tokens: MAX_TOKENS_BLOCOS_VARIAVEIS,
      system: systemBlocks,
      messages: [{ role: 'user', content: user }],
    },
    { headers: headersCacheEstendido() },
  )

  const rawJson =
    result.content
      .filter((b) => b.type === 'text')
      .map((b) => ('text' in b ? b.text : ''))
      .join('') || ''

  if (ttftMs == null) {
    ttftMs = Math.round(
      (typeof performance !== 'undefined' && performance.now
        ? performance.now()
        : Date.now()) - ttftStart,
    )
  }

  const aiParts = parseBlocosVariaveisIa(rawJson)
  const fullText = montarPeticaoHibrida(fixed, aiParts)
  emitirEmFatias(fullText, opts.onDelta)

  const totalIaMs = Math.round(
    (typeof performance !== 'undefined' && performance.now
      ? performance.now()
      : Date.now()) - t0,
  )
  const u = usageDeRespostaAnthropic(result.usage)

  void registrarIaUsage({
    userId: opts.userId,
    officeId: opts.officeId ?? null,
    acao: 'peticao_hibrida',
    modelo: MODELO_PRINCIPAL,
    ...u,
    agentType: opts.agentType,
    meta: { modo: 'blocos_variaveis' },
  })

  return {
    text: fullText,
    timing: {
      ttftMs,
      totalIaMs,
      inputTokens: u.inputTokens,
      outputTokens: u.outputTokens,
      cacheCreationTokens: u.cacheCreationTokens,
      cacheReadTokens: u.cacheReadTokens,
      continuacoes: 0,
    },
  }
}