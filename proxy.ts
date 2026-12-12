import { type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/update-session'

/**
 * Proxy (Next.js 16 — substitui middleware.ts).
 * Renova sessão; bloqueia /admin e /escolha se lawyers.is_super_admin ≠ true.
 * NÃO usa cargo CEO/Dono de escritório. NÃO manda super_admin de /dashboard → /escolha.
 * Se cookie marple_panel=sistema e path=/escolha, redireciona para /dashboard.
 */
export async function proxy(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  matcher: [
    /*
     * Ignora estáticos, health check e assets. Inclui /dashboard, /escolha, /admin, etc.
     */
    '/((?!_next/static|_next/image|favicon.ico|api/health|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?)$).*)',
  ],
}
