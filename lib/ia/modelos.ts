/**
 * Fonte única dos nomes de modelo Anthropic + preços de estimativa.
 * Não troque o modelo só para contornar limite de contexto — compacte.
 */

/** Chat / IA consultora. */
export const MODELO_CHAT = 'claude-haiku-5-5'

/** Extração, resumo de anexo, título, classificação, compactação. */
export const MODELO_AUX = 'claude-haiku-5-5'

/** Petições, contratos personalizados, análise previdenciária, revisão de peça. */
export const MODELO_PETICAO = 'claude-sonnet-5-5'

/** Aliases legados (mesmo valor). Preferir MODELO_CHAT / MODELO_AUX / MODELO_PETICAO. */
export const MODELO_PRINCIPAL = MODELO_PETICAO
export const MODELO_RAPIDO = MODELO_AUX
export const MODELO_HAIKU = MODELO_AUX

/** Limite a partir do qual o Haiku 5.5 cobra a faixa alta (5×). */
export const LIMITE_TOKENS_HAIKU_FAIXA_BAIXA = 100_000

/** Compactar quando o contexto estimado passa deste valor. */
export const LIMITE_TOKENS_COMPACTAR = 80_000

/** Alerta soft — começar a compactar preventivamente. */
export const LIMITE_TOKENS_ALERTA = 70_000

/** Últimas mensagens mantidas após resumo do histórico. */
export const CHAT_ULTIMAS_MSGS = 12

/** Após compactação por tokens, manter estas mensagens recentes. */
export const CHAT_ULTIMAS_APOS_COMPACTAR = 10

/** Partes de PDF ~60k tokens (chars aproximados; 1 token ≈ 4 chars PT). */
export const CHARS_POR_PARTE_PDF = 60_000 * 4

/** Cotação USD→BRL para estimativas de custo. */
export const USD_PARA_BRL = 5.4

export type PrecosModelo = {
  input: number
  output: number
  cacheWrite: number
  cacheRead: number
  /** Faixa alta (Haiku > 100k tokens de input efetivo). */
  inputAlto?: number
  outputAlto?: number
  cacheWriteAlto?: number
  cacheReadAlto?: number
}

/**
 * Preços US$ / 1M tokens.
 * Sonnet 5.5: 2 / 10 (cache read 0,10).
 * Haiku 5.5: 0,10 / 0,50 até 100k (cache 0,01); 0,50 / 2,50 acima.
 */
export const PRECOS_USD_POR_1M: Record<string, PrecosModelo> = {
  [MODELO_PETICAO]: {
    input: 2,
    output: 10,
    cacheWrite: 2.5,
    cacheRead: 0.1,
  },
  [MODELO_CHAT]: {
    input: 0.1,
    output: 0.5,
    cacheWrite: 0.125,
    cacheRead: 0.01,
    inputAlto: 0.5,
    outputAlto: 2.5,
    cacheWriteAlto: 0.625,
    cacheReadAlto: 0.05,
  },
  // legado (logs antigos)
  'claude-haiku-4-5-20251001': {
    input: 1,
    output: 5,
    cacheWrite: 1.25,
    cacheRead: 0.1,
  },
  'claude-sonnet-4-6': {
    input: 3,
    output: 15,
    cacheWrite: 3.75,
    cacheRead: 0.3,
  },
}

/** Custo máximo previsto no mês (R$) por plano comercial — alerta Admin. */
export const CUSTO_MAX_PREVISTO_BRL: Record<string, number> = {
  trial: 15,
  starter: 30, // Autônomo
  autonomo: 30,
  plus: 80, // Pequeno
  pequeno: 80,
  premium: 200, // Médio
  medio: 200,
  enterprise: 500,
}

export function precosDoModelo(modelo: string): PrecosModelo {
  if (PRECOS_USD_POR_1M[modelo]) return PRECOS_USD_POR_1M[modelo]
  if (modelo.includes('haiku')) return PRECOS_USD_POR_1M[MODELO_CHAT]
  return PRECOS_USD_POR_1M[MODELO_PETICAO]
}

function faixaAlta(modelo: string, inputEfetivo: number): boolean {
  const p = precosDoModelo(modelo)
  if (p.inputAlto == null) return false
  return inputEfetivo > LIMITE_TOKENS_HAIKU_FAIXA_BAIXA
}

export function estimarCustoUsd(opts: {
  modelo: string
  inputTokens: number
  outputTokens: number
  cacheCreationTokens?: number
  cacheReadTokens?: number
}): number {
  const p = precosDoModelo(opts.modelo)
  const cacheWrite = opts.cacheCreationTokens ?? 0
  const cacheRead = opts.cacheReadTokens ?? 0
  const inputEfetivo = opts.inputTokens + cacheWrite + cacheRead
  const alto = faixaAlta(opts.modelo, inputEfetivo)
  const inputRate = alto && p.inputAlto != null ? p.inputAlto : p.input
  const outputRate = alto && p.outputAlto != null ? p.outputAlto : p.output
  const cacheWriteRate =
    alto && p.cacheWriteAlto != null ? p.cacheWriteAlto : p.cacheWrite
  const cacheReadRate =
    alto && p.cacheReadAlto != null ? p.cacheReadAlto : p.cacheRead

  const usd =
    (opts.inputTokens / 1_000_000) * inputRate +
    (opts.outputTokens / 1_000_000) * outputRate +
    (cacheWrite / 1_000_000) * cacheWriteRate +
    (cacheRead / 1_000_000) * cacheReadRate
  return Math.round(usd * 1_000_000) / 1_000_000
}

export function estimarCustoBrl(opts: {
  modelo: string
  inputTokens: number
  outputTokens: number
  cacheCreationTokens?: number
  cacheReadTokens?: number
}): number {
  const usd = estimarCustoUsd(opts)
  return Math.round(usd * USD_PARA_BRL * 10_000) / 10_000
}

export function custoMaxPrevistoPlano(plan: string | null | undefined): number {
  const key = String(plan || 'trial').toLowerCase()
  return CUSTO_MAX_PREVISTO_BRL[key] ?? CUSTO_MAX_PREVISTO_BRL.trial
}
