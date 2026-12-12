/** Tipos do pipeline híbrido de petição (Prompt L). */

export type PeticaoModo = 'sonnet' | 'hibrido'

export const PETICAO_MODO_PADRAO: PeticaoModo = 'sonnet'

export type DadosClienteExtraidos = {
  nome?: string | null
  cpf?: string | null
  nb?: string | null
  endereco?: string | null
  der?: string | null
  dib?: string | null
  data_nascimento?: string | null
  estado_civil?: string | null
  profissao?: string | null
  nacionalidade?: string | null
  rg?: string | null
  sexo?: string | null
  beneficio?: string | null
  motivo_indeferimento?: string | null
  valor_causa?: string | null
  /** Campos extras livres (não sensíveis digitados pela IA como fato). */
  extras?: Record<string, string>
}

export type ResumoAnexo = {
  titulo: string
  resumo: string
  tipo?: string | null
}

export type ExtracaoPeticao = {
  cliente: DadosClienteExtraidos
  anexos: ResumoAnexo[]
  fatosBrutos: string[]
}

export type FatoPlano = {
  id: string // F1..Fn
  texto: string
  /** Origem nos dados do cliente / anexos (obrigatório). */
  fonte: string
}

export type TesePlano = {
  id: string // T1..Tn
  enunciado: string
  /** IDs de fatos F1..Fn */
  fatos: string[]
  /** Identificador/citação SOMENTE da base jurídica vigente */
  baseLegal: string
  jurisprudencia?: string | null
}

export type PedidoPlano = {
  id: string // P1..Pn
  texto: string
  /** ID da tese T1..Tn que fundamenta o pedido */
  teseId: string
}

export type PlanoPeticao = {
  fatos: FatoPlano[]
  teses: TesePlano[]
  pedidos: PedidoPlano[]
  estrutura: string[]
  pontosAtencao: string[]
}

export type SecoesRedacao = {
  qualificacao: string
  fatos: string
  fundamentacao: string
  pedidos: string
}

export type SecaoProblema =
  | 'plano'
  | 'qualificacao'
  | 'fatos'
  | 'fundamentacao'
  | 'pedidos'
  | 'tese'
  | 'citacoes'

export type RefacaoRegistro = {
  secao: SecaoProblema
  motivo: string
  tentativa: number
  em: string
}

export type ResultadoTravas = {
  ok: boolean
  problemas: Array<{ secao: SecaoProblema; motivo: string }>
  marcarRevisaoHumana: boolean
  avisosCitacao: string[]
}

export type ResultadoPeticaoHibrida = {
  texto: string
  plano: PlanoPeticao
  extracao: ExtracaoPeticao
  secoes: SecoesRedacao
  refacoes: RefacaoRegistro[]
  marcarRevisaoHumana: boolean
  avisosCitacao: string[]
  timing: {
    ttftMs: number | null
    totalIaMs: number
    inputTokens: number
    outputTokens: number
    cacheCreationTokens: number
    cacheReadTokens: number
    continuacoes: number
  }
}
