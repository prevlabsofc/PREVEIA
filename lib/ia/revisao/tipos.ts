/**
 * Tipos da revisão pós-geração (Prompt M / FASE 3).
 * Haiku (forma/dados/citações) + Sonnet (mérito) em paralelo.
 */

export const GRAVIDADES_PONTO = ['baixa', 'media', 'alta', 'critica'] as const
export type GravidadePonto = (typeof GRAVIDADES_PONTO)[number]

export const FONTES_REVISAO = ['haiku', 'sonnet', 'sistema'] as const
export type FonteRevisao = (typeof FONTES_REVISAO)[number]

export type PontoAtencaoRevisao = {
  id: string
  gravidade: GravidadePonto
  /** Trecho ou localização no texto. */
  trecho: string
  /** Descrição do problema. */
  problema: string
  /** Sugestão de correção. */
  sugestao: string
  fonte: FonteRevisao
  categoria?: string
}

export type TimingRevisao = {
  haikuMs: number | null
  sonnetMs: number | null
  citacoesMs: number | null
  totalMs: number
  persistMs: number | null
}

export type UsageTokens = {
  inputTokens: number
  outputTokens: number
  cacheCreationTokens: number
  cacheReadTokens: number
}

export type ResultadoRevisaoPeticao = {
  pontos: PontoAtencaoRevisao[]
  status: 'revisado' | 'erro'
  erroMensagem?: string | null
  timing: TimingRevisao
  usageHaiku: UsageTokens
  usageSonnet: UsageTokens
}

export type InputRevisaoPeticao = {
  texto: string
  formData?: Record<string, unknown> | null
  resumosAnexos?: string | null
  agentType?: string | null
  clientName?: string | null
  /** Identificadores vigentes da base jurídica (texto). */
  basesPermitidas?: string | null
}

export const CHAVE_FORM_REVISAO = '_revisao_ia' as const

export type PayloadFormRevisao = {
  pontos: PontoAtencaoRevisao[]
  concluidaEm: string
  timing?: TimingRevisao
  erroMensagem?: string | null
}
