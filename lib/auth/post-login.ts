import { isSuperAdmin, type SuperAdminFields } from '@/lib/auth/super-admin'

/**
 * Rota da escolha Autônomo/Escritório. Não é mais destino automático de login:
 * `onboarding_done === false` não bloqueia o dashboard.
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
 * - padrão → /dashboard
 *
 * `lawyers.onboarding_done` não manda mais para /onboarding. Quem fechou a aba
 * no meio da escolha, ou quem ficou com a flag antiga, entra no dashboard.
 * Cadastro novo chega em /onboarding pelo redirect explícito do registro;
 * Google novo, pelo sinal `_needs_onboarding_atuacao` no layout.
 */
export function resolvePostLoginPath(opts: {
  lawyer?: PostLoginLawyer | null
  next?: string | null
}): string {
  const explicit = safeInternalPath(opts.next, null)
  if (explicit) return explicit

  if (isSuperAdmin(opts.lawyer)) return '/escolha'

  return '/dashboard'
}
