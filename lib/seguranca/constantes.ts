/**
 * Constantes SEC-2 — limites de taxa, custo IA e entrada.
 * Preços/cotas sempre calculados no servidor (ignorar cliente).
 */

/** Auth: login / registro / recuperar senha — por IP. */
export const RATE_AUTH_POR_IP = { limite: 5, janelaSegundos: 60 } as const

/** Rotas públicas (portal, documento, aceite). */
export const RATE_PUBLICO_POR_IP = { limite: 60, janelaSegundos: 60 } as const

/** Uploads. */
export const RATE_UPLOAD_POR_IP = { limite: 30, janelaSegundos: 60 } as const

/** Webhooks por origem. */
export const RATE_WEBHOOK_POR_ORIGEM = { limite: 120, janelaSegundos: 60 } as const

/** IA por usuário (além da cota de plano). */
export const RATE_IA_POR_USUARIO = { limite: 40, janelaSegundos: 60 } as const

/** Contas trial por IP por dia calendário UTC. */
export const TRIAL_CONTAS_POR_IP_DIA = 2

/** Turnstile após N falhas de login no mesmo e-mail+IP. */
export const LOGIN_FALHAS_ANTES_TURNSTILE = 3

/**
 * Se o gasto do dia do escritório > X × (custo máximo previsto do plano / 30),
 * pausa IA daquele escritório.
 */
export const IA_CORTE_MULTIPLO_MEDIA_PLANO = 5

/** Corte global diário em BRL — pausa toda a IA. */
export const IA_CORTE_GLOBAL_DIA_BRL = 500

/** Limite aproximado de tokens de entrada por requisição de IA. */
export const IA_MAX_TOKENS_ENTRADA = 80_000

/** Tamanho máximo de texto de entrada (chars) por request de IA. */
export const IA_MAX_CHARS_ENTRADA = 200_000

/** Anexos máximos por request (reforço). */
export const IA_MAX_ANEXOS = 8

/** Upload: tamanho absoluto máximo (bytes) independente do plano. */
export const UPLOAD_MAX_BYTES_ABSOLUTO = 50 * 1024 * 1024

export const MSG_429 =
  'Muitas requisições. Aguarde um minuto e tente novamente.' as const
