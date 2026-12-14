import { createServerClient, type SetAllCookies } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import type { User } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import {
  MARPLE_PANEL_ADMIN,
  MARPLE_PANEL_COOKIE,
  MARPLE_PANEL_SISTEMA,
} from '@/lib/auth/panel-preference'
import { resolveIsSuperAdmin } from '@/lib/auth/super-admin'

const REFRESH_BUFFER_SEC = 120

function withSessionCookies(from: NextResponse, to: NextResponse) {
  for (const c of from.cookies.getAll()) {
    to.cookies.set(c)
  }
  return to
}

function clearPanelCookie(res: NextResponse) {
  res.cookies.set(MARPLE_PANEL_COOKIE, '', { path: '/', maxAge: 0 })
  return res
}

function userFromClaimsSub(sub: string): User {
  return { id: sub } as User
}

/**
 * Atualiza a sessão Supabase nos cookies.
 * Gate: /admin e /escolha só se lawyers.is_super_admin (resolveIsSuperAdmin).
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const path = request.nextUrl.pathname
  if (
    path === '/api/health' ||
    path.startsWith('/api/health/') ||
    path === '/api/manifest'
  ) {
    return supabaseResponse
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) {
    return supabaseResponse
  }

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet: Parameters<SetAllCookies>[0]) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value)
        }
        supabaseResponse = NextResponse.next({ request })
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options)
        }
      },
    },
  })

  const {
    data: { session },
  } = await supabase.auth.getSession()
  const now = Math.floor(Date.now() / 1000)
  const exp = session?.expires_at ?? 0
  const shouldRefresh = !session || exp < now + REFRESH_BUFFER_SEC

  let user: User | null = null

  if (shouldRefresh) {
    const {
      data: { user: u },
    } = await supabase.auth.getUser()
    user = u
  } else {
    const { data: claimsData } = await supabase.auth.getClaims()
    const sub = claimsData?.claims?.sub
    if (typeof sub === 'string' && sub) {
      user = userFromClaimsSub(sub)
    }
  }

  const panel = request.cookies.get(MARPLE_PANEL_COOKIE)?.value
  const wantsReset = request.nextUrl.searchParams.has('reset')
  const isAdminPath = path === '/admin' || path.startsWith('/admin/')
  const isEscolhaPath = path === '/escolha'

  if (isAdminPath || isEscolhaPath) {
    if (!user) {
      const redirect = NextResponse.redirect(new URL('/login', request.url))
      return withSessionCookies(supabaseResponse, clearPanelCookie(redirect))
    }

    const ok = await resolveIsSuperAdmin(supabase, user.id)
    if (!ok) {
      const redirect = NextResponse.redirect(new URL('/dashboard', request.url))
      return withSessionCookies(supabaseResponse, clearPanelCookie(redirect))
    }
  }

  if (user && isEscolhaPath && panel === MARPLE_PANEL_SISTEMA && !wantsReset) {
    const redirect = NextResponse.redirect(new URL('/dashboard', request.url))
    return withSessionCookies(supabaseResponse, redirect)
  }

  if (user && isEscolhaPath && panel === MARPLE_PANEL_ADMIN && !wantsReset) {
    const redirect = NextResponse.redirect(new URL('/admin', request.url))
    return withSessionCookies(supabaseResponse, redirect)
  }

  return supabaseResponse
}