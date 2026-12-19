import { gerarCodigoErro } from '@/lib/erros/codigo'
import {
  horarioBrasiliaAgora,
  navegadorResumo,
  obterIdentidadeErro,
  obterVersaoAppSync,
  resumirMensagemTecnica,
  rotaSemQuery,
  rotaTelaAtual,
} from '@/lib/erros/contexto'
import {
  MENSAGENS_ERRO,
  type OrigemErro,
  type RelatorioErro,
  type TipoErroMarple,
} from '@/lib/erros/tipos'

type ClassificarInput = {
  statusHttp?: number | null
  mensagem?: unknown
  rotaApi?: string | null
  metodo?: string | null
  origem?: OrigemErro
  timeout?: boolean
  offline?: boolean
  sentryEventId?: string | null
  codigo?: string
}

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

function mensagemPareceRede(msg: string): boolean {
  return /failed to fetch|networkerror|network request failed|load failed|err_address_unreachable|err_connection|err_name_not_resolved|err_internet_disconnected|fetch failed|econnrefused|enotfound|connection closed|err_connection_closed|net::err_/i.test(
    msg,
  )
}

function mensagemPareceTimeout(msg: string): boolean {
  return /timeout|timed out|aborted|deadline|etimedout/i.test(msg)
}

function mensagemPareceRls(msg: string): boolean {
  return /row-level security|violates row-level security|rls|permission denied|not allowed/i.test(
    msg,
  )
}

export function classificarTipoErro(input: ClassificarInput): TipoErroMarple {
  if (input.offline || (input.offline !== false && isOffline() && !input.statusHttp)) {
    return 'NET'
  }

  const msg = resumirMensagemTecnica(input.mensagem, 300)

  if (input.timeout || mensagemPareceTimeout(msg)) return 'TMO'

  const status = input.statusHttp ?? null
  if (status === 401) return 'AUT'
  if (status === 403 || mensagemPareceRls(msg)) return 'PER'
  if (status === 404) return 'NFD'
  if (status === 500 || status === 502 || status === 503 || status === 504) return 'SRV'

  if (!status && mensagemPareceRede(msg)) {
    return isOffline() ? 'NET' : 'TMO'
  }

  if (input.origem === 'tela') return 'TEL'

  if (status != null && status >= 500) return 'SRV'

  return 'TEL'
}

export function montarRelatorioErro(input: ClassificarInput): RelatorioErro {
  const tipo = classificarTipoErro(input)
  const codigo = input.codigo || gerarCodigoErro(tipo)
  const agora = new Date()
  const id = obterIdentidadeErro()

  const registroAutomatico =
    tipo === 'SRV' || tipo === 'TMO' || tipo === 'TEL'

  return {
    codigo,
    tipo,
    titulo: MENSAGENS_ERRO[tipo],
    origem: input.origem || 'desconhecido',
    rotaTela: rotaTelaAtual(),
    rotaApi: rotaSemQuery(input.rotaApi),
    metodo: input.metodo ? String(input.metodo).toUpperCase().slice(0, 12) : null,
    statusHttp: input.statusHttp ?? null,
    mensagemTecnica: resumirMensagemTecnica(input.mensagem),
    horarioIso: agora.toISOString(),
    horarioBrasilia: horarioBrasiliaAgora(agora),
    versaoApp: obterVersaoAppSync(),
    navegador: navegadorResumo(),
    userId: id.userId,
    officeId: id.officeId,
    sentryEventId: input.sentryEventId || null,
    someQuandoOnline: tipo === 'NET',
    podeTentarDeNovo: tipo === 'NET' || tipo === 'TMO' || tipo === 'SRV' || tipo === 'TEL',
    registroAutomatico,
  }
}

export function classificarErroHttp(
  status: number,
  opts?: {
    mensagem?: unknown
    rotaApi?: string | null
    metodo?: string | null
  },
): RelatorioErro {
  return montarRelatorioErro({
    statusHttp: status,
    mensagem: opts?.mensagem,
    rotaApi: opts?.rotaApi,
    metodo: opts?.metodo,
    origem: 'api',
  })
}

export function classificarErroRede(opts?: {
  mensagem?: unknown
  rotaApi?: string | null
  metodo?: string | null
  timeout?: boolean
}): RelatorioErro {
  return montarRelatorioErro({
    mensagem: opts?.mensagem,
    rotaApi: opts?.rotaApi,
    metodo: opts?.metodo,
    timeout: opts?.timeout,
    offline: isOffline(),
    origem: 'rede',
  })
}

export function classificarErroSupabase(error: {
  message?: string | null
  code?: string | null
  details?: string | null
  hint?: string | null
  status?: number | null
}): RelatorioErro {
  const msg = [error.message, error.details, error.hint, error.code]
    .filter(Boolean)
    .join(' — ')
  const status =
    error.status ??
    (mensagemPareceRls(msg) ? 403 : undefined)
  return montarRelatorioErro({
    statusHttp: status ?? null,
    mensagem: msg,
    origem: 'supabase',
  })
}

export function classificarErroTela(error: unknown): RelatorioErro {
  return montarRelatorioErro({
    mensagem: error,
    origem: 'tela',
  })
}
