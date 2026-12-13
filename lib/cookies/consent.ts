export const COOKIE_CONSENT_KEY = 'marple_cookie_consent_v1'
export const COOKIE_CONSENT_EVENT = 'marple:cookie-consent'

export type CookieConsent = {
  analytics: boolean
  updatedAt: string
}

export function lerCookieConsent(): CookieConsent | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(COOKIE_CONSENT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CookieConsent>
    if (typeof parsed.analytics !== 'boolean') return null
    return {
      analytics: parsed.analytics,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    }
  } catch {
    return null
  }
}

export function salvarCookieConsent(analytics: boolean): CookieConsent {
  const value: CookieConsent = {
    analytics,
    updatedAt: new Date().toISOString(),
  }
  try {
    localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(value))
    window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_EVENT, { detail: value }))
  } catch {
    /* storage bloqueado */
  }
  return value
}

export function analyticsPermitido(): boolean {
  return lerCookieConsent()?.analytics === true
}
