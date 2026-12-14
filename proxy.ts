import { type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/update-session'
import { aplicarRateLimitProxy } from '@/lib/seguranca/proxy-rate'

/**
 * Proxy (Next.js 16 — substitui middleware.ts; NÃO recriar middleware.ts).
 * Sessão: updateSession usa getClaims() quando o JWT ainda é válido e
 * getUser() só perto do expiry (evita auth.users/sessions a cada request).
 * SEC-2: rate limit em auth / públicas / uploads / webhooks.
 * Redirects de login/admin/escolha: Agente 5 — não alterar aqui.
 */
export async function proxy(request: NextRequest) {
  const limited = aplicarRateLimitProxy(request)
  if (limited) return limited
  return updateSession(request)
}

export const config = {
  matcher: [
    /*
     * Exclui: _next/static, _next/image, favicon.ico, /api/health, /api/manifest,
     * e arquivos com extensão (inclui txt: /llms.txt, /llms-full.txt, /robots.txt).
     */
    '/((?!_next/static|_next/image|favicon.ico|api/health|api/manifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?|txt)$).*)',
  ],
}
