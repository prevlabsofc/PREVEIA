/** Reexporta presets de rate limit para imports curtos. */
export {
  RATE_AUTH_POR_IP as RATE_AUTH,
  RATE_PUBLICO_POR_IP as RATE_PUBLICO,
  RATE_UPLOAD_POR_IP as RATE_UPLOAD,
  RATE_WEBHOOK_POR_ORIGEM as RATE_WEBHOOK,
  RATE_IA_POR_USUARIO as RATE_IA,
  MSG_429,
} from '@/lib/seguranca/constantes'

export { checarRateLimit, resposta429, rateLimitPorIp } from '@/lib/seguranca/rate-limit'
