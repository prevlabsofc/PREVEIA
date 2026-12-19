/**
 * Tipos e mensagens padronizadas de erro Marple (avisos para testers/usuários).
 * Sem dados de cliente — só códigos técnicos.
 */

export type TipoErroMarple =
  | 'NET' // sem internet / falha de rede antes de resposta
  | 'TMO' // timeout / conexão fechada
  | 'SRV' // 500 / 502 / 503 / 504
  | 'AUT' // 401 — sessão expirada
  | 'PER' // 403 / RLS
  | 'NFD' // 404
  | 'TEL' // exceção React / erro inesperado na tela

export type OrigemErro = 'api' | 'supabase' | 'rede' | 'tela' | 'desconhecido'

export type RelatorioErro = {
  codigo: string
  tipo: TipoErroMarple
  titulo: string
  origem: OrigemErro
  /** Rota da tela (pathname), sem query. */
  rotaTela: string | null
  /** Rota da API sem query string. */
  rotaApi: string | null
  metodo: string | null
  statusHttp: number | null
  /** Mensagem técnica resumida (máx. 200 chars), sem PII. */
  mensagemTecnica: string
  horarioIso: string
  horarioBrasilia: string
  versaoApp: string | null
  navegador: string | null
  userId: string | null
  officeId: string | null
  sentryEventId: string | null
  /** Se true, some sozinho quando a conexão voltar. */
  someQuandoOnline: boolean
  /** Se true, oferece botão "Tentar de novo". */
  podeTentarDeNovo: boolean
  /** Auto-registro no servidor (5xx, timeout, tela). */
  registroAutomatico: boolean
}

export const MENSAGENS_ERRO: Record<TipoErroMarple, string> = {
  NET: 'Você está sem internet. Assim que a conexão voltar, tente de novo.',
  TMO: 'O servidor não respondeu a tempo.',
  SRV: 'Tivemos um problema no servidor.',
  AUT: 'Sua sessão expirou. Entre de novo.',
  PER: 'Você não tem permissão para fazer isso.',
  NFD: 'Não encontramos o que você procurou.',
  TEL: 'Algo deu errado nesta tela.',
}

export const TIMEOUT_PADRAO_MS = 30_000
export const TIMEOUT_LONGO_MS = 120_000

export class MarpleErro extends Error {
  readonly codigo: string
  readonly tipo: TipoErroMarple
  readonly relatorio: RelatorioErro

  constructor(relatorio: RelatorioErro) {
    super(relatorio.titulo)
    this.name = 'MarpleErro'
    this.codigo = relatorio.codigo
    this.tipo = relatorio.tipo
    this.relatorio = relatorio
  }
}
