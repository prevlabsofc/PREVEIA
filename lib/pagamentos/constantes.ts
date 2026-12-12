/**
 * Constantes do ciclo Pix (InfinitePay não tem assinatura na API).
 * Ajustáveis por env sem redeploy de lógica.
 */

/** Dias antes do vencimento para gerar link Pix + e-mail + notificação. */
export const PIX_DIAS_ANTES_VENCIMENTO = Number(
  process.env.PIX_DIAS_ANTES_VENCIMENTO || 5,
)

/** Lembrete adicional N dias após o vencimento. */
export const PIX_DIAS_LEMBRETE_APOS_VENCIMENTO = Number(
  process.env.PIX_DIAS_LEMBRETE_APOS_VENCIMENTO || 3,
)

/**
 * Após X dias sem pagamento a partir do vencimento, o acesso é bloqueado
 * (status past_due). Dados NÃO são apagados.
 */
export const PIX_DIAS_GRACE = Number(process.env.PIX_DIAS_GRACE || 5)

export function appBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '') ||
    'https://marple.com.br'
  return raw.replace(/\/$/, '')
}
