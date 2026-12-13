/**
 * Constantes do Monitor de Fontes Oficiais.
 */

/** Limite diário de gasto IA do monitor (BRL). Ao passar: parar e avisar. */
export const MONITOR_LIMITE_GASTO_DIARIO_BRL = 25

/** User-Agent identificado (respeitar robots / limites). */
export const MONITOR_USER_AGENT =
  'MarpleMonitorFontes/1.0 (+https://marple.com.br; contato=suporte@marple.com.br)'

export const MONITOR_FETCH_TIMEOUT_MS = 20_000
export const MONITOR_FETCH_RETRIES = 2
export const MONITOR_RETRY_DELAY_MS = 1_200

/** Variação aceita vs valor anterior (salário mínimo e similares). */
export const VARIACAO_MIN_PCT = -5
export const VARIACAO_MAX_PCT = 20

/** Dias sem aprovação → lembretes. */
export const DIAS_LEMBRETE_PENDENCIA = 3
export const DIAS_ESCALAR_SUPER_ADMIN = 7
export const DIAS_FONTE_ERRO_AVISO = 3

export const ACAO_IA_MONITOR = 'monitor_fontes' as const

export const CHAVES_VALOR = [
  'salario_minimo',
  'teto_rgps',
  'limite_rpv',
  'inpc_mes',
  'ipca_mes',
] as const

export type ChaveValorOficial = (typeof CHAVES_VALOR)[number]

export const LINK_ADMIN_MONITOR = '/admin/monitor'
