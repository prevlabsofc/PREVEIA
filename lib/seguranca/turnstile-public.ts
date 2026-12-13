/** Site key pública do Turnstile (segura em NEXT_PUBLIC_*). */

export function turnstileSiteKey(): string | null {
  const k = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()
  return k || null
}

export function turnstilePublicoAtivo(): boolean {
  return Boolean(turnstileSiteKey())
}
