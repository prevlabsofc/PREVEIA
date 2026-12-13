export type GravidadeRevisao = 'erro' | 'atencao' | 'sugestao'

export type FonteVerificacao = 'codigo' | 'ia'

export type PontoRevisao = {
  id: string
  gravidade: GravidadeRevisao
  fonte: FonteVerificacao
  titulo: string
  motivo: string
  trecho: string
  /** Offset aproximado no texto (para highlight). */
  offset?: number
  length?: number
  categoria:
    | 'numeracao'
    | 'paragrafo'
    | 'valor'
    | 'campo'
    | 'lgpd'
    | 'base_juridica'
    | 'estilo'
    | 'contradicao'
    | 'outro'
  /** Se true, bloqueia publicação (LGPD). */
  bloqueia?: boolean
}

export type ResultadoRevisaoCodigo = {
  pontos: PontoRevisao[]
  bloqueioLgpd: boolean
}

export type ResultadoRevisaoIa = {
  pontos: PontoRevisao[]
  usage?: {
    inputTokens: number
    outputTokens: number
    modelo: string
  }
}

export type RelatorioRevisao = {
  pontos: PontoRevisao[]
  errosAbertos: number
  atencoes: number
  sugestoes: number
  bloqueioLgpd: boolean
}
