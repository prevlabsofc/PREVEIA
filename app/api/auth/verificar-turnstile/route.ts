/**
 * POST /api/auth/verificar-turnstile
 * Usado em registro, recuperar senha e portal (quando Turnstile ativo).
 */

import { z } from 'zod'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'
import { parseJsonZod } from '@/lib/seguranca/entrada'
import { rateLimitPorIp, RATE_AUTH } from '@/lib/seguranca'
import { verificarTurnstile } from '@/lib/seguranca/turnstile'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({
  turnstile_token: z.string().max(2048).optional().nullable(),
  contexto: z
    .enum(['registro', 'recuperar', 'portal', 'login'])
    .default('registro'),
})

export async function POST(req: Request) {
  const rate = await rateLimitPorIp(req, {
    prefixo: 'auth-turnstile',
    limite: RATE_AUTH.limite,
    janelaSegundos: RATE_AUTH.janelaSegundos,
  })
  if (!rate.ok) return rate.response

  const parsed = await parseJsonZod(req, schema)
  if (!parsed.ok) return parsed.response

  const ip = ipDaRequisicao(req)
  const turnstile = await verificarTurnstile({
    token: parsed.data.turnstile_token,
    ip,
    obrigatorio: true,
    rota: `/api/auth/verificar-turnstile:${parsed.data.contexto}`,
  })

  if (!turnstile.ok) {
    return Response.json(
      { ok: false, codigo: turnstile.codigo, message: turnstile.message },
      { status: 403 },
    )
  }

  return Response.json({ ok: true, skipped: turnstile.skipped })
}
