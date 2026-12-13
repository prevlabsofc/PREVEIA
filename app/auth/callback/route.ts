import { NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '@/lib/supabase/database.types'
import {
  resolvePostLoginPath,
  safeInternalPath,
} from '@/lib/auth/post-login'

/**
 * Callback OAuth (Google etc.).
 * Ex.: /auth/callback?code=...&next=/convite/CODIGO
 *
 * Destino padrão: /dashboard (não /ia).
 * onboarding_done não desvia o callback. Convite em ?next= ou cookie segue o escritório.
 *
 * URLs a autorizar no Supabase Auth → Redirect URLs:
 * - https://marple.com.br/auth/callback
 * - http://localhost:3000/auth/callback
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const nextParam = safeInternalPath(url.searchParams.get('next'), null)
  const origin = url.origin

  const cookieStore = await cookies()
  const inviteCookie = cookieStore.get('marple_invite_code')?.value

  let next: string | null = nextParam
  if (inviteCookie && !(next && next.startsWith('/convite/'))) {
    next = `/convite/${encodeURIComponent(inviteCookie)}`
  }

  if (!code) {
    const dest = next || '/dashboard'
    const res = NextResponse.redirect(new URL(dest, origin))
    clearInviteCookie(res)
    return res
  }

  let response = NextResponse.redirect(new URL(next || '/dashboard', origin))

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(
          cookiesToSet: {
            name: string
            value: string
            options?: Record<string, unknown>
          }[],
        ) {
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options as Parameters<typeof response.cookies.set>[2])
          }
        },
      },
    },
  )

  const { error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) {
    console.error('[auth/callback] exchangeCodeForSession:', error.message)
    const { captureException } = await import('@/lib/monitoring/sentry')
    captureException(error, { tags: { rota: 'auth_callback' } })
    const login = new URL('/login', origin)
    login.searchParams.set('error', error.message)
    const loginRes = NextResponse.redirect(login)
    for (const c of response.cookies.getAll()) {
      loginRes.cookies.set(c.name, c.value)
    }
    return loginRes
  }

  {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user?.id) {
      const { trackServerEvent } = await import('@/lib/analytics/server')
      trackServerEvent(user.id, 'login', { metodo: 'google' })
    }

    // Sem ?next= explícito (nem convite): resolve por flags do lawyer.
    if (!next) {
      let lawyer: {
        role?: string | null
        is_super_admin?: boolean | null
        onboarding_done?: boolean | null
      } | null = null
      if (user) {
        const { data } = await supabase
          .from('lawyers')
          .select('role, is_super_admin, onboarding_done')
          .eq('id', user.id)
          .maybeSingle()
        lawyer = data
      }
      const dest = resolvePostLoginPath({ lawyer, next: null })
      const destRes = NextResponse.redirect(new URL(dest, origin))
      for (const c of response.cookies.getAll()) {
        destRes.cookies.set(c.name, c.value)
      }
      response = destRes
    }
  }

  clearInviteCookie(response)
  return response
}

function clearInviteCookie(res: NextResponse) {
  res.cookies.set('marple_invite_code', '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
}
