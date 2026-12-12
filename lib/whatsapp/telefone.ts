/**
 * Normaliza telefone BR para E.164 sem '+' (formato Meta: 5511999999999).
 */

export function telefoneParaE164(raw: string | null | undefined): string | null {
  if (!raw) return null
  let digits = String(raw).replace(/\D/g, '')
  if (!digits) return null

  // Remove zeros à esquerda comuns em cópias
  digits = digits.replace(/^0+/, '')

  if (digits.startsWith('55') && digits.length >= 12 && digits.length <= 13) {
    return digits
  }

  // DDD + número (10 ou 11 dígitos)
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`
  }

  // Já internacional sem 55
  if (digits.length >= 12 && digits.length <= 15) {
    return digits
  }

  return null
}

export function telefoneValidoE164(e164: string | null | undefined): boolean {
  if (!e164) return false
  return /^55\d{10,11}$/.test(e164) || /^\d{10,15}$/.test(e164)
}
