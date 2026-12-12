import type { ComunicacaoDjen } from '@/lib/djen'

export type ContagemPrazoIntimacao = 'uteis' | 'corridos'

export type ConfirmacaoStatus =
  | 'a_confirmar'
  | 'confirmado'
  | 'ajustado'
  | 'descartado'

export type VinculoIntimacao = 'vinculado' | 'sem_vinculo'

export type TriagemIntimacao = {
  tipoAto: string
  processo: string
  pedido: string
  resumo: string
  /** Sugestão da IA; o código valida/aplica. */
  prazoDiasSugerido: number
  contagemSugerida: ContagemPrazoIntimacao
}

export type ContaPrazoResultado = {
  dataBase: string
  dias: number
  contagem: ContagemPrazoIntimacao
  dataPrazo: string
  feriadosPulados: string[]
  contaTexto: string
}

export type VinculoResultado = {
  vinculo: VinculoIntimacao
  processoId: string | null
  clientId: string | null
  clienteNome: string
  responsavelId: string | null
}

export type OabAlvo = {
  lawyerId: string
  officeId: string | null
  oabNumero: string
  oabUf: string
  email: string | null
  nome: string | null
  ownerId: string | null
}

export type ImportacaoIntimacaoOpts = {
  lawyerId: string
  officeId: string | null
  emailResponsavel?: string | null
  nomeResponsavel?: string | null
  ownerId?: string | null
  /** Janela DJEN (AAAA-MM-DD). */
  dataInicio?: string
  dataFim?: string
  tribunal?: string
  /** Se false, não chama Haiku (só regras heurísticas). */
  usarIa?: boolean
  /** Notificar app+e-mail ao criar. */
  notificar?: boolean
}

export type ResultadoImportacaoIntimacao = {
  ok: true
  encontradas: number
  novas: number
  jaImportadas: number
  parcial: boolean
  prazos: Record<string, unknown>[]
  errosTriagem: number
}

export type ComunicacaoComTriagem = {
  comunicacao: ComunicacaoDjen
  triagem: TriagemIntimacao
  conta: ContaPrazoResultado
  vinculo: VinculoResultado
}
