/**
 * Validade do link de redefinição de senha (fluxo /recuperar → e-mail → /redefinir).
 *
 * Token = Supabase Auth (`resetPasswordForEmail`). A expiração REAL não é
 * controlada no app: configure no painel Supabase
 * Authentication → Emails → Email OTP Expiration = 900 segundos (15 min).
 *
 * Esta constante serve só para copy da UI / texto sugerido do e-mail.
 * Não tente sobrescrever a validade do OTP no código.
 */

export const RESET_LINK_TTL_MINUTES = 15

/** Texto curto após envio em /recuperar. */
export const MSG_RESET_LINK_ENVIADO = `Enviamos um link. Ele vale por ${RESET_LINK_TTL_MINUTES} minutos.`

/** Link expirado ou já usado em /redefinir. */
export const MSG_RESET_LINK_EXPIRADO = `Este link expirou (ele vale por ${RESET_LINK_TTL_MINUTES} minutos)`

/**
 * Texto sugerido para o template de e-mail no painel Supabase
 * (Auth → Email Templates → Reset Password). Não há template próprio no repo
 * nem webhook Resend para este fluxo — o envio é do GoTrue.
 *
 * Inclua: "Este link expira em 15 minutos. Se expirar, peça outro em /recuperar."
 * Remova menções a "1 hora" / "24 horas".
 */
export const MSG_RESET_EMAIL_EXPIRA = `Este link expira em ${RESET_LINK_TTL_MINUTES} minutos. Se expirar, é só pedir outro.`

/** Monta /recuperar com e-mail pré-preenchido (sem logar o valor). */
export function pathRecuperarComEmail(email: string | null | undefined): string {
  const trimmed = email?.trim()
  if (!trimmed) return '/recuperar'
  return `/recuperar?email=${encodeURIComponent(trimmed)}`
}

/** Detecta erro de OTP/link expirado ou inválido (query/hash do redirect Auth). */
export function isErroLinkResetExpirado(params: {
  error?: string | null
  error_code?: string | null
  error_description?: string | null
  code?: string | null
  message?: string | null
}): boolean {
  const blob = [
    params.error,
    params.error_code,
    params.error_description,
    params.code,
    params.message,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  if (!blob) return false

  if (
    /otp_expired|expired|invalid.*(token|link|otp)|access_denied|flow_state.*not.?found|token.?not.?found|already.?used|one.?time/i.test(
      blob,
    )
  ) {
    return true
  }

  return false
}
