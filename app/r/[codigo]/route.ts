/**
 * GET /r/[codigo] — grava cookie de indicação e redireciona ao registro.
 */

import { NextResponse } from 'next/server'
import {
  INDICACAO_COOKIE,
  INDICACAO_COOKIE_DIAS,
  appBaseUrl,
} from '@/lib/pagamentos/constantes'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ codigo: string }> },
) {
  const { codigo: raw } = await ctx.params
  const codigo = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16)

  const dest = new URL('/registro', appBaseUrl())
  if (codigo.length >= 4) {
    dest.searchParams.set('ref', codigo)
  }

  const res = NextResponse.redirect(dest)
  if (codigo.length >= 4) {
    res.cookies.set(INDICACAO_COOKIE, codigo, {
      path: '/',
      maxAge: INDICACAO_COOKIE_DIAS * 24 * 60 * 60,
      sameSite: 'lax',
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
    })
  }
  return res
}
