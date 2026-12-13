/**
 * Rate limit no proxy (Next.js 16) para paths sensíveis.
 * Usa backend síncrono/rápido: memória + tentativa Upstash fetch.
 */

import { NextRequest, NextResponse } from 'next/server'
import {
  RATE_AUTH_POR_IP,
  RATE_PUBLICO_POR_IP,
  RATE_UPLOAD_POR_IP,
  RATE_WEBHOOK_POR_ORIGEM,
  MSG_429,
} from '@/lib/seguranca/constantes'

const memoria = new Map<string, { count: number; reset: number }>()

function ipFrom(req: NextRequest): string {
  const xf = req.headers.get('x-forwarded-for') || ''
  const first = xf.split(',')[0]?.trim()
  if (first) return first.slice(0, 64)
  return (req.headers.get('x-real-ip') || 'unknown').slice(0, 64)
}

function hit(chave: string, limite: number, janelaMs: number): boolean {
  const now = Date.now()
  const rec = memoria.get(chave)
  if (!rec || now > rec.reset) {
    memoria.set(chave, { count: 1, reset: now + janelaMs })
    return true
  }
  if (rec.count >= limite) return false
  rec.count++
  return true
}

type Regra = {
  match: (path: string) => boolean
  prefixo: string
  limite: number
  janelaSegundos: number
}

const REGRAS: Regra[] = [
  {
    match: (p) =>
      p === '/login' ||
      p.startsWith('/login') ||
      p === '/registro' ||
      p.startsWith('/registro') ||
      p === '/recuperar' ||
      p.startsWith('/recuperar') ||
      p === '/redefinir' ||
      p.startsWith('/redefinir') ||
      p.startsWith('/api/auth'),
    prefixo: 'auth',
    limite: RATE_AUTH_POR_IP.limite,
    janelaSegundos: RATE_AUTH_POR_IP.janelaSegundos,
  },
  {
    match: (p) =>
      p.startsWith('/api/portal') ||
      p.startsWith('/portal') ||
      p.startsWith('/api/documento/') ||
      p.startsWith('/api/cartilha/') ||
      p.startsWith('/api/lgpd/aceite'),
    prefixo: 'publico',
    limite: RATE_PUBLICO_POR_IP.limite,
    janelaSegundos: RATE_PUBLICO_POR_IP.janelaSegundos,
  },
  {
    match: (p) =>
      p.includes('/upload') ||
      p.startsWith('/api/armazenamento') ||
      p.startsWith('/api/modelos-prontos/upload'),
    prefixo: 'upload',
    limite: RATE_UPLOAD_POR_IP.limite,
    janelaSegundos: RATE_UPLOAD_POR_IP.janelaSegundos,
  },
  {
    match: (p) =>
      p.startsWith('/api/webhook') ||
      p.includes('/webhook'),
    prefixo: 'webhook',
    limite: RATE_WEBHOOK_POR_ORIGEM.limite,
    janelaSegundos: RATE_WEBHOOK_POR_ORIGEM.janelaSegundos,
  },
]

export function aplicarRateLimitProxy(
  request: NextRequest,
): NextResponse | null {
  const path = request.nextUrl.pathname
  const ip = ipFrom(request)

  for (const r of REGRAS) {
    if (!r.match(path)) continue
    const ok = hit(
      `${r.prefixo}:${ip}`,
      r.limite,
      r.janelaSegundos * 1000,
    )
    if (!ok) {
      return NextResponse.json(
        { error: 'rate_limit', codigo: 'rate_limit', message: MSG_429 },
        {
          status: 429,
          headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' },
        },
      )
    }
    break
  }
  return null
}
