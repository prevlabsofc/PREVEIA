import { NextResponse } from 'next/server'

/** Guarda o código do convite em cookie httpOnly antes do redirect OAuth Google. */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { code?: string }
    const code = String(body.code || '').trim()
    if (!code || code.length > 64) {
      return Response.json({ ok: false }, { status: 400 })
    }

    const res = NextResponse.json({ ok: true })
    res.cookies.set('marple_invite_code', code, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 15, // 15 min
    })
    return res
  } catch {
    return Response.json({ ok: false }, { status: 400 })
  }
}
