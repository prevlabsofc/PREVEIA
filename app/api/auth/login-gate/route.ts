/**
 * POST /api/auth/login-gate
 * Verifica se Turnstile é necessário / valida token antes do signIn.
 * Também registra falhas e limpa após sucesso.
 */

import { z } from 'zod'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'
import { parseJsonZod, emailSchema } from '@/lib/seguranca/entrada'
import {
  exigeTurnstileLogin,
  limparLoginFalhas,
  registrarLoginFalha,
} from '@/lib/seguranca/login-falhas'
import { rateLimitPorIp, RATE_AUTH } from '@/lib/seguranca'
import { turnstileAtivo, verificarTurnstile } from '@/lib/seguranca/turnstile'
import { turnstileSiteKey } from '@/lib/seguranca/turnstile-public'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({
  email: emailSchema,
  acao: z.enum(['checar', 'falha', 'sucesso', 'verificar']),
  turnstile_token: z.string().max(2048).optional().nullable(),
})

export async function POST(req: Request) {
  const rate = await rateLimitPorIp(req, {
    prefixo: 'auth-login-gate',
    limite: RATE_AUTH.limite,
    janelaSegundos: RATE_AUTH.janelaSegundos,
  })
  if (!rate.ok) return rate.response

  const parsed = await parseJsonZod(req, schema)
  if (!parsed.ok) return parsed.response

  const ip = ipDaRequisicao(req)
  const { email, acao, turnstile_token } = parsed.data

  if (acao === 'checar') {
    const exige = await exigeTurnstileLogin({ email, ip })
    return Response.json({
      exige_turnstile: exige && turnstileAtivo(),
      turnstile_ativo: turnstileAtivo(),
      site_key: turnstileSiteKey(),
    })
  }

  if (acao === 'falha') {
    const r = await registrarLoginFalha({ email, ip })
    return Response.json({
      ok: true,
      tentativas: r.tentativas,
      exige_turnstile: r.exigeTurnstile && turnstileAtivo(),
    })
  }

  if (acao === 'sucesso') {
    await limparLoginFalhas({ email, ip })
    return Response.json({ ok: true })
  }

  // verificar — Turnstile obrigatório se ativo e exigido (ou sempre no registro via outro endpoint)
  const exige = await exigeTurnstileLogin({ email, ip })
  const turnstile = await verificarTurnstile({
    token: turnstile_token,
    ip,
    obrigatorio: exige,
    rota: '/api/auth/login-gate',
  })
  if (!turnstile.ok) {
    return Response.json(
      { ok: false, codigo: turnstile.codigo, message: turnstile.message },
      { status: 403 },
    )
  }
  return Response.json({ ok: true, skipped: turnstile.skipped })
}
