/**
 * Feature flag WhatsApp Cloud API: ligado só com as 4 envs presentes.
 * Sem elas, envio/webhook ficam desligados (soft-disable).
 */

export type WhatsAppEnvConfig = {
  token: string
  phoneId: string
  verifyToken: string
  appSecret: string
}

function trimEnv(name: string): string {
  return (process.env[name] || '').trim()
}

/** Todas as chaves obrigatórias presentes e não vazias. */
export function whatsappHabilitado(): boolean {
  return Boolean(
    trimEnv('WHATSAPP_TOKEN') &&
      trimEnv('WHATSAPP_PHONE_ID') &&
      trimEnv('WHATSAPP_VERIFY_TOKEN') &&
      trimEnv('WHATSAPP_APP_SECRET'),
  )
}

/** Retorna config tipada ou null se o recurso estiver desligado. */
export function whatsappConfig(): WhatsAppEnvConfig | null {
  if (!whatsappHabilitado()) return null
  return {
    token: trimEnv('WHATSAPP_TOKEN'),
    phoneId: trimEnv('WHATSAPP_PHONE_ID'),
    verifyToken: trimEnv('WHATSAPP_VERIFY_TOKEN'),
    appSecret: trimEnv('WHATSAPP_APP_SECRET'),
  }
}

export const WHATSAPP_API_VERSION = 'v21.0'

export function whatsappGraphBaseUrl(): string {
  return `https://graph.facebook.com/${WHATSAPP_API_VERSION}`
}
