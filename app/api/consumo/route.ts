/**
 * GET /api/consumo — resumo de cotas do usuário logado (barra lateral + avisos).
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { obterConsumoCota } from '@/lib/planos/cota'
import { PACOTES_AVULSOS, normalizarPlano } from '@/lib/planos/limites'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const consumo = await obterConsumoCota({
    userId: contexto.sessao.user.id,
    officeId: contexto.acesso.officeId,
  })

  if (!consumo) {
    return Response.json({ error: 'consumo_indisponivel' }, { status: 503 })
  }

  const plan = normalizarPlano(consumo.plan)
  const podeComprarPacote = plan !== 'trial'

  return Response.json({
    ...consumo,
    podeComprarPacote,
    pacotes: podeComprarPacote ? PACOTES_AVULSOS : null,
  })
}
