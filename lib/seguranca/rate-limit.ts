/**
 * Rate limit SEC-2: Upstash (se UPSTASH_* existir) ou Postgres (RPC).
 * Fallback em memória só em último caso (dev / sem service role).
 */

import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { MSG_429 } from '@/lib/seguranca/constantes'
import { registrarSegurancaEvento } from '@/lib/seguranca/eventos'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'

export { MSG_429 }

type RateResult = {
  ok: boolean
  usado: number
  limite: number
}

const memoria = new Map<string, { count: number; reset: number }>()

function rateMemoria(
  chave: string,
  limite: number,
  janelaMs: number,
): RateResult {
  const now = Date.now()
  const rec = memoria.get(chave)
  if (!rec || now > rec.reset) {
    memoria.set(chave, { count: 1, reset: now + janelaMs })
    return { ok: true, usado: 1, limite }
  }
  if (rec.count >= limite) return { ok: false, usado: rec.count, limite }
  rec.count++
  return { ok: true, usado: rec.count, limite }
}

function upstashConfigured(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
      process.env.UPSTASH_REDIS_REST_TOKEN?.trim(),
  )
}

async function rateUpstash(
  chave: string,
  limite: number,
  janelaSegundos: number,
): Promise<RateResult | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim()
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  if (!url || !token) return null

  const key = `rl:${chave}`
  try {
    // Pipeline: INCR + EXPIRE na primeira vez
    const res = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', key],
        ['EXPIRE', key, String(janelaSegundos), 'NX'],
      ]),
    })
    if (!res.ok) return null
    const data = (await res.json()) as Array<{ result?: number }>
    const usado = Number(data?.[0]?.result) || 0
    return { ok: usado <= limite, usado, limite }
  } catch {
    return null
  }
}

async function ratePostgres(
  chave: string,
  limite: number,
  janelaSegundos: number,
): Promise<RateResult | null> {
  const admin = tryCreateAdminClient()
  if (!admin) return null
  try {
    const { data, error } = await admin.rpc('consumir_rate_limit', {
      p_chave: chave.slice(0, 200),
      p_limite: limite,
      p_janela_segundos: janelaSegundos,
    })
    if (error || !data || typeof data !== 'object') return null
    const row = data as { ok?: boolean; usado?: number; limite?: number }
    return {
      ok: Boolean(row.ok),
      usado: Number(row.usado) || 0,
      limite: Number(row.limite) || limite,
    }
  } catch {
    return null
  }
}

/**
 * Consome 1 unidade. Prefere Upstash → Postgres → memória.
 */
export async function checarRateLimit(opts: {
  chave: string
  limite: number
  janelaSegundos?: number
  ip?: string | null
  userId?: string | null
  rota?: string | null
  registrarEvento?: boolean
}): Promise<RateResult> {
  const janela = opts.janelaSegundos ?? 60
  const chave = opts.chave

  if (upstashConfigured()) {
    const r = await rateUpstash(chave, opts.limite, janela)
    if (r) {
      if (!r.ok && opts.registrarEvento !== false) {
        void registrarSegurancaEvento({
          tipo: 'rate_limit_429',
          severidade: 'aviso',
          ip: opts.ip,
          userId: opts.userId,
          rota: opts.rota,
          detalhe: { chave, usado: r.usado, limite: r.limite, backend: 'upstash' },
        })
      }
      return r
    }
  }

  const pg = await ratePostgres(chave, opts.limite, janela)
  if (pg) {
    if (!pg.ok && opts.registrarEvento !== false) {
      void registrarSegurancaEvento({
        tipo: 'rate_limit_429',
        severidade: 'aviso',
        ip: opts.ip,
        userId: opts.userId,
        rota: opts.rota,
        detalhe: { chave, usado: pg.usado, limite: pg.limite, backend: 'postgres' },
      })
    }
    return pg
  }

  const mem = rateMemoria(chave, opts.limite, janela * 1000)
  if (!mem.ok && opts.registrarEvento !== false) {
    void registrarSegurancaEvento({
      tipo: 'rate_limit_429',
      severidade: 'aviso',
      ip: opts.ip,
      userId: opts.userId,
      rota: opts.rota,
      detalhe: { chave, usado: mem.usado, limite: mem.limite, backend: 'memoria' },
    })
  }
  return mem
}

export function resposta429(message: string = MSG_429): Response {
  return Response.json(
    { error: 'rate_limit', codigo: 'rate_limit', message },
    {
      status: 429,
      headers: {
        'Retry-After': '60',
        'Cache-Control': 'no-store',
      },
    },
  )
}

/** Helper: rate por IP da request. */
export async function rateLimitPorIp(
  req: Request,
  opts: {
    prefixo: string
    limite: number
    janelaSegundos?: number
    userId?: string | null
  },
): Promise<{ ok: true } | { ok: false; response: Response }> {
  const ip = ipDaRequisicao(req)
  const r = await checarRateLimit({
    chave: `${opts.prefixo}:${ip}`,
    limite: opts.limite,
    janelaSegundos: opts.janelaSegundos,
    ip,
    userId: opts.userId,
    rota: opts.prefixo,
  })
  if (!r.ok) return { ok: false, response: resposta429() }
  return { ok: true }
}
