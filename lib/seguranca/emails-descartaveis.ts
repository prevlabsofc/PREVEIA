/**
 * Lista de domínios de e-mail descartáveis / temporários (SEC-2).
 * Usada no registro, trial e checagens de cota.
 */

const DOMINIOS = [
  'mailinator.com',
  'guerrillamail.com',
  'guerrillamailblock.com',
  'sharklasers.com',
  'grr.la',
  'guerrillamail.info',
  'guerrillamail.biz',
  'guerrillamail.de',
  'guerrillamail.net',
  'spam4.me',
  'trashmail.com',
  'trashmail.me',
  'trashmail.net',
  'tempmail.com',
  'temp-mail.org',
  'temp-mail.io',
  'tmpmail.org',
  'tmpmail.net',
  '10minutemail.com',
  '10minutemail.net',
  'yopmail.com',
  'yopmail.fr',
  'discard.email',
  'discardmail.com',
  'mailnesia.com',
  'maildrop.cc',
  'getnada.com',
  'emailondeck.com',
  'throwaway.email',
  'fakeinbox.com',
  'mohmal.com',
  'tempail.com',
  'tempr.email',
  'dispostable.com',
  'mailcatch.com',
  'inboxkitten.com',
  'mailsac.com',
  'mailnull.com',
  'spamgourmet.com',
  'mintemail.com',
  'mytemp.email',
  'tempinbox.com',
  'burnermail.io',
  'guerrillamail.org',
  'pokemail.net',
  'spam.la',
  'bccto.me',
  'chacuo.net',
  'armyspy.com',
  'dayrep.com',
  'einrot.com',
  'fleckens.hu',
  'gustr.com',
  'jourrapide.com',
  'rhyta.com',
  'superrito.com',
  'teleworm.us',
  'mailforspam.com',
  'trash-mail.com',
  'getairmail.com',
  'fakebox.org',
  'mailtemp.net',
  'tempmailo.com',
  'emailfake.com',
  'crazymailing.com',
  'tempmailaddress.com',
] as const

export const EMAILS_DESCARTAVEIS = new Set(
  DOMINIOS.map((d) => d.toLowerCase()),
)

export function dominioEmail(email: string): string {
  const parts = String(email || '')
    .trim()
    .toLowerCase()
    .split('@')
  return parts.length === 2 ? parts[1]! : ''
}

export function ehEmailDescartavel(email: string): boolean {
  const dom = dominioEmail(email)
  if (!dom) return false
  if (EMAILS_DESCARTAVEIS.has(dom)) return true
  return /^(temp|trash|fake|spam|discard|throwaway|guerrilla)/i.test(
    dom.split('.')[0] || '',
  )
}
