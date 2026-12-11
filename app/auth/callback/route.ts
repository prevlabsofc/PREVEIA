import { NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

/**
 * Callback OAuth (Google etc.).
 * Ex.: /auth/callback?code=...&next=/convite/CODIGO
 *
 * URLs a autorizar no Supabase Auth → Redirect URLs:
 * - https://marple.com.br/auth/callback
 * - http://localhost:3000/auth/callback
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const nextRaw = url.searchParams.get('next') || '/ia'
  const origin = url.origin

  // Só caminhos relativos internos (anti open-redirect).
  let next = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/ia'

  const cookieStore = await cookies()
  const inviteCookie = cookieStore.get('marple_invite_code')?.value
  if (inviteCookie && !next.startsWith('/convite/')) {
    next = `/convite/${encodeURIComponent(inviteCookie)}`
  }

  if (!code) {
    const res = NextResponse.redirect(new URL(next, origin))
    clearInviteCookie(res)
    return res
  }

  const redirectUrl = new URL(next, origin)
  let response = NextResponse.redirect(redirectUrl)

  const supabase = createServerClient(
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
    const login = new URL('/login', origin)
    login.searchParams.set('error', error.message)
    response = NextResponse.redirect(login)
    return response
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
