export {
  RATE_AUTH_POR_IP,
  RATE_PUBLICO_POR_IP,
  RATE_UPLOAD_POR_IP,
  RATE_WEBHOOK_POR_ORIGEM,
  RATE_IA_POR_USUARIO,
  TRIAL_CONTAS_POR_IP_DIA,
  LOGIN_FALHAS_ANTES_TURNSTILE,
  IA_CORTE_MULTIPLO_MEDIA_PLANO,
  IA_CORTE_GLOBAL_DIA_BRL,
  IA_MAX_TOKENS_ENTRADA,
  IA_MAX_CHARS_ENTRADA,
  IA_MAX_ANEXOS,
  UPLOAD_MAX_BYTES_ABSOLUTO,
  MSG_429,
} from '@/lib/seguranca/constantes'

export {
  EMAILS_DESCARTAVEIS,
  dominioEmail,
  ehEmailDescartavel,
} from '@/lib/seguranca/emails-descartaveis'

export {
  checarRateLimit,
  resposta429,
  rateLimitPorIp,
} from '@/lib/seguranca/rate-limit'

export {
  RATE_AUTH,
  RATE_PUBLICO,
  RATE_UPLOAD,
  RATE_WEBHOOK,
  RATE_IA,
} from '@/lib/seguranca/rate-limit-presets'

export {
  turnstileSiteKey,
  turnstileAtivo,
  verificarTurnstile,
} from '@/lib/seguranca/turnstile'

export { registrarSegurancaEvento } from '@/lib/seguranca/eventos'
export type { SegurancaEventoTipo, SegurancaSeveridade } from '@/lib/seguranca/eventos'

export {
  escapePostgrestFilterValue,
  escapePostgrestOrEq,
  escapePostgrestOrIlike,
  montarOr,
} from '@/lib/seguranca/postgrest-escape'

export {
  sanitizarNomeArquivo,
  validarUploadBuffer,
  svgContemScript,
} from '@/lib/seguranca/upload'

export {
  gerarSecretTotp,
  verificarCodigoTotp,
  criptografarSecret,
  descriptografarSecret,
  otpauthUrl,
  statusTotpAdmin,
  exigirTotpAdmin,
} from '@/lib/seguranca/totp'

export {
  registrarWebhookEvento,
  rateLimitWebhook,
  marcarWebhookInvalido,
} from '@/lib/seguranca/webhook-idempotencia'
export type { WebhookOrigem } from '@/lib/seguranca/webhook-idempotencia'

export {
  iaEstaPausada,
  aplicarCortesCustoIa,
  validarEntradaIa,
  estimarTokens,
} from '@/lib/seguranca/ia-corte'

export {
  hashIdentidade,
  checarOuRegistrarTrialIdentidade,
  checarLimiteTrialIpDia,
  registrarIdentidadesTrial,
} from '@/lib/seguranca/trial-unicidade'

export {
  sanitizarHtml,
  REHYPE_SANITIZE_SCHEMA,
} from '@/lib/seguranca/sanitize-html'

export {
  parseJsonZod,
  parseQueryZod,
  parseParamsZod,
  uuidSchema,
  tokenPublicoSchema,
  emailSchema,
  turnstileTokenSchema,
} from '@/lib/seguranca/entrada'

export {
  registrarLoginFalha,
  limparLoginFalhas,
  exigeTurnstileLogin,
} from '@/lib/seguranca/login-falhas'
