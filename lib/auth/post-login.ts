import { isSuperAdmin, type SuperAdminFields } from '@/lib/auth/super-admin'

/**
 * Destino do onboarding / chat de primeiro uso (só se onboarding_done = false).
 * /onboarding conclui ou pula e grava onboarding_done = true (1×).
 */
export const FIRST_USE_PATH = '/onboarding'

export type PostLoginLawyer = SuperAdminFields & {
  onboarding_done?: boolean | null
}

/**
 * Caminho relativo interno seguro (anti open-redirect).
 * Aceita só strings que começam com "/" e não com "//".
 */
export function safeInternalPath(
  next?: string | null,
  fallback: string | null = null,
): string | null {
  if (next == null) return fallback
  const n = String(next).trim()
  if (n.startsWith('/') && !n.startsWith('//')) return n
  return fallback
}

/**
 * Destino pós-login (e-mail/senha, Google, /auth/callback).
 * - ?next= interno tem prioridade (ex.: /convite/[codigo])
 * - Super admin → /escolha
 * - onboarding_done === false → chat de primeiro uso
 * - padrão → /dashboard
 */
export function resolvePostLoginPath(opts: {
  lawyer?: PostLoginLawyer | null
  next?: string | null
}): string {
  const explicit = safeInternalPath(opts.next, null)
  if (explicit) return explicit

  if (isSuperAdmin(opts.lawyer)) return '/escolha'

  if (opts.lawyer?.onboarding_done === false) return FIRST_USE_PATH

  return '/dashboard'
}
