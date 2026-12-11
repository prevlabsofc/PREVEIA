/**
 * Constantes ÚNICAS de modelos Anthropic.
 * Para voltar ao modelo anterior de petições/contratos personalizados,
 * altere só MODELO_PRINCIPAL abaixo.
 */

/** Redação principal: petições, contratos personalizados, análise previdenciária. */
export const MODELO_PRINCIPAL = 'claude-sonnet-5-5'

/** Tarefas auxiliares: título, extração, resumo, chat enxuto, assistente. */
export const MODELO_RAPIDO = 'claude-haiku-4-5-20251001'

/** Alias legível. */
export const MODELO_HAIKU = MODELO_RAPIDO

/**
 * Preços de referência USD / 1M tokens (Anthropic, aprox. 2026).
 * Usados só para estimativa de custo em R$ no monitoramento.
 */
export const PRECOS_USD_POR_1M: Record<
  string,
  { input: number; output: number; cacheWrite: number; cacheRead: number }
> = {
  [MODELO_PRINCIPAL]: {
    input: 3,
    output: 15,
    cacheWrite: 3.75,
    cacheRead: 0.3,
  },
  [MODELO_RAPIDO]: {
    input: 1,
    output: 5,
    cacheWrite: 1.25,
    cacheRead: 0.1,
  },
  // legado (logs antigos)
  'claude-sonnet-4-6': {
    input: 3,
    output: 15,
    cacheWrite: 3.75,
    cacheRead: 0.3,
  },
}

/** Cotação USD→BRL usada nas estimativas (atualize se necessário). */
export const USD_PARA_BRL = 5.7

export function precosDoModelo(modelo: string) {
  return (
    PRECOS_USD_POR_1M[modelo] ||
    PRECOS_USD_POR_1M[MODELO_PRINCIPAL]
  )
}

export function estimarCustoBrl(opts: {
  modelo: string
  inputTokens: number
  outputTokens: number
  cacheCreationTokens?: number
  cacheReadTokens?: number
}): number {
  const p = precosDoModelo(opts.modelo)
  const cacheWrite = opts.cacheCreationTokens ?? 0
  const cacheRead = opts.cacheReadTokens ?? 0
  // Tokens de cache não entram de novo como input “cheio”; Anthropic
  // reporta input + cache_creation + cache_read em campos separados.
  const usd =
    (opts.inputTokens / 1_000_000) * p.input +
    (opts.outputTokens / 1_000_000) * p.output +
    (cacheWrite / 1_000_000) * p.cacheWrite +
    (cacheRead / 1_000_000) * p.cacheRead
  return Math.round(usd * USD_PARA_BRL * 10_000) / 10_000
}
