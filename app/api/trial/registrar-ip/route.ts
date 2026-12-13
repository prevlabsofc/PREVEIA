/**
 * POST /api/trial/registrar-ip — registra IP + identidades do cadastro trial.
 * SEC-2: reforça limite IP/mês, IP/dia, CPF/OAB/CNPJ/dispositivo.
 */

import { z } from 'zod'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import {
  ehEmailDescartavel,
  ipDaRequisicao,
  registrarOuChecarTrialIp,
} from '@/lib/planos/anti-abuso'
import { parseJsonZod } from '@/lib/seguranca/entrada'
import { registrarIdentidadesTrial } from '@/lib/seguranca/trial-unicidade'
import { rateLimitPorIp, RATE_AUTH } from '@/lib/seguranca'
import { verificarTurnstile } from '@/lib/seguranca/turnstile'
import { registrarSegurancaEvento } from '@/lib/seguranca/eventos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const bodySchema = z.object({
  cpf: z.string().max(20).optional().nullable(),
  oab: z.string().max(40).optional().nullable(),
  cnpj: z.string().max(20).optional().nullable(),
  dispositivo_hash: z.string().max(128).optional().nullable(),
  turnstile_token: z.string().max(2048).optional().nullable(),
})

export async function POST(req: Request) {
  const rate = await rateLimitPorIp(req, {
    prefixo: 'trial-registrar',
    limite: RATE_AUTH.limite,
    janelaSegundos: RATE_AUTH.janelaSegundos,
  })
  if (!rate.ok) return rate.response

  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const parsed = await parseJsonZod(req, bodySchema)
  // Body vazio é aceitável (compat com clientes antigos)
  const body = parsed.ok
    ? parsed.data
    : {
        cpf: null,
        oab: null,
        cnpj: null,
        dispositivo_hash: null,
        turnstile_token: null,
      }

  const email = sessao.user.email || ''
  if (ehEmailDescartavel(email)) {
    void registrarSegurancaEvento({
      tipo: 'email_descartavel',
      severidade: 'alto',
      userId: sessao.user.id,
      ip: ipDaRequisicao(req),
      rota: '/api/trial/registrar-ip',
    })
    return Response.json(
      {
        ok: false,
        codigo: 'email_descartavel',
        message: 'E-mails temporários não são permitidos no teste grátis.',
      },
      { status: 403 },
    )
  }

  const ip = ipDaRequisicao(req)

  const turnstile = await verificarTurnstile({
    token: body.turnstile_token,
    ip,
    obrigatorio: false,
    rota: '/api/trial/registrar-ip',
    userId: sessao.user.id,
  })
  if (!turnstile.ok) {
    return Response.json(
      { ok: false, codigo: turnstile.codigo, message: turnstile.message },
      { status: 403 },
    )
  }

  const ids = await registrarIdentidadesTrial({
    userId: sessao.user.id,
    cpf: body.cpf,
    oab: body.oab,
    cnpj: body.cnpj,
    dispositivoHash: body.dispositivo_hash,
    ip,
  })
  if (!ids.ok) {
    return Response.json(
      {
        ok: false as const,
        codigo: ids.codigo || 'trial_bloqueio',
        message: ids.message || 'Limite de teste atingido.',
      },
      { status: 403 },
    )
  }

  const result = await registrarOuChecarTrialIp({
    ip,
    userId: sessao.user.id,
  })

  if (!result.ok) {
    return Response.json(
      {
        ok: false as const,
        codigo: 'trial_ip_limite',
        message:
          'Limite de contas de teste neste IP atingido neste mês (máx. 2).',
        usados: result.usados,
        limite: result.limite,
      },
      { status: 403 },
    )
  }

  return Response.json({
    ok: true as const,
    usados: result.usados,
    limite: result.limite,
  })
}
