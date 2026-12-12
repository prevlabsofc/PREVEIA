/**
 * Tipos da análise previdenciária híbrida (Prompt P / FASE 3).
 */

import type {
  ResultadoCarencia,
  ResultadoIdade,
  ResultadoTempoContribuicao,
  VinculoCnis,
} from '@/lib/calculos-previdenciarios'

/** Mesma flag do pipeline de petição: offices.peticao_modo */
export type AnaliseModo = 'sonnet' | 'hibrido'

export type EntradaAnalise = {
  tipoBeneficio: string
  dataNascimento?: string | null
  dataRequerimento?: string | null
  tempoContribuicaoTexto?: string | null
  rendaFamiliar?: number | null
  situacaoAtual?: string | null
  observacoes?: string | null
  clienteNome?: string | null
  clienteCpf?: string | null
  zona?: 'rural' | 'urbana' | null
  profissao?: string | null
  sexo?: 'M' | 'F' | null
  /** Vínculos CNIS explícitos; se ausentes, deriva do tempo informado. */
  vinculos?: VinculoCnis[] | null
  peticoesAnteriores?: number | null
}

export type RegraTransicaoAvaliacao = {
  id: string
  nome: string
  elegivel: boolean | null
  detalhe: string
}

export type ResultadoCalculosAnalise = {
  idade: ResultadoIdade | null
  tempo: ResultadoTempoContribuicao
  carencia: ResultadoCarencia | null
  regrasTransicao: RegraTransicaoAvaliacao[]
  estimativaValorMensal: number | null
  estimativaAtrasados: number | null
  mesesAtrasados: number | null
  salarioMinimo: number | null
  tetoInss: number | null
  dib: string | null
  der: string | null
  avisos: string[]
  /** Bloco textual com números — a IA NÃO recalcula. */
  numerosTexto: string
}

export type PartesAnaliseHibrida = {
  /** Bloco de números (código). */
  calculos: string
  /** Haiku: histórico, vínculos, documentos faltantes. */
  descritivo: string
  /** Sonnet: conclusão, estratégia, riscos, benefício mais vantajoso. */
  juizo: string
}

export type UsageAnalise = {
  inputTokens: number
  outputTokens: number
  cacheCreationTokens: number
  cacheReadTokens: number
}

export type ResultadoAnalise = {
  texto: string
  modo: AnaliseModo
  calculos: ResultadoCalculosAnalise | null
  partes: PartesAnaliseHibrida | null
  usage: UsageAnalise
  modelo: string
  totalIaMs: number
}
