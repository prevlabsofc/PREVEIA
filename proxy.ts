import { type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/update-session'

/**
 * Proxy (Next.js 16 — substitui middleware.ts; NÃO recriar middleware.ts).
 * Sessão: updateSession usa getClaims() quando o JWT ainda é válido e
 * getUser() só perto do expiry (evita auth.users/sessions a cada request).
 * Redirects de login/admin/escolha: Agente 5 — não alterar aqui.
 */
export async function proxy(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  matcher: [
    /*
     * Exclui: _next/static, _next/image, favicon.ico, /api/health,
     * e arquivos com extensão (png|jpg|jpeg|gif|svg|webp|ico|css|js|woff|woff2).
     */
    '/((?!_next/static|_next/image|favicon.ico|api/health|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?)$).*)',
  ],
}
