/**
 * POST /api/trial/registrar-ip — registra IP do cadastro trial (máx. 2/mês).
 */

import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import {
  ehEmailDescartavel,
  ipDaRequisicao,
  registrarOuChecarTrialIp,
} from '@/lib/planos/anti-abuso'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const email = sessao.user.email || ''
  if (ehEmailDescartavel(email)) {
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
  const result = await registrarOuChecarTrialIp({
    ip,
    userId: sessao.user.id,
  })

  if (!result.ok) {
    return Response.json(
      {
        ok: false as const,
        codigo: 'trial_ip_limite',
        message: 'Limite de contas de teste neste IP atingido neste mês (máx. 2).',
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
