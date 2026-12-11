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

  try {
    const consumo = await obterConsumoCota({
      userId: contexto.sessao.user.id,
      officeId: contexto.acesso.officeId,
      throwOnError: true,
    })

    if (!consumo) {
      console.error('[api/consumo] consumo null sem throw', {
        userId: contexto.sessao.user.id,
      })
      return Response.json(
        {
          erro: 'Não foi possível carregar o consumo agora.',
          codigo: 'consumo_indisponivel',
        },
        { status: 503 },
      )
    }

    const plan = normalizarPlano(consumo.plan)
    const podeComprarPacote = plan !== 'trial'

    return Response.json({
      ...consumo,
      podeComprarPacote,
      pacotes: podeComprarPacote ? PACOTES_AVULSOS : null,
    })
  } catch (e: unknown) {
    const err = e as { message?: string; code?: string; codigo?: string }
    console.error(
      '[api/consumo] Supabase:',
      err?.message || e,
      err?.code || err?.codigo,
    )
    return Response.json(
      {
        erro: err?.message || 'Erro ao consultar consumo.',
        codigo: err?.codigo || err?.code || 'consumo_indisponivel',
      },
      { status: 503 },
    )
  }
}
