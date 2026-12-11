/**
 * GET /api/consumo — resumo de cotas do usuário logado (barra lateral + avisos).
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { obterResumoCota } from '@/lib/planos/cota'
import { PACOTES_AVULSOS, normalizarPlano } from '@/lib/planos/limites'
import { normalizeAdminSupabaseError } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  try {
    const resumo = await obterResumoCota(
      contexto.sessao.user.id,
      contexto.acesso.officeId,
    )

    if (!resumo) {
      console.error('[api/consumo] resumo null', {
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

    const plan = normalizarPlano(resumo.plan)
    const podeComprarPacote = plan !== 'trial' && !resumo.ilimitado

    return Response.json({
      ...resumo.consumo,
      usado: resumo.usado,
      limite: resumo.limite,
      ilimitado: resumo.ilimitado,
      isSuperAdmin: resumo.isSuperAdmin,
      podeComprarPacote,
      pacotes: podeComprarPacote ? PACOTES_AVULSOS : null,
    })
  } catch (e: unknown) {
    const normalized = normalizeAdminSupabaseError(e)
    const err = normalized as Error & { code?: string; codigo?: string }
    console.error(
      '[api/consumo] Supabase:',
      err.message,
      err.codigo || err.code,
    )
    return Response.json(
      {
        erro: err.message || 'Erro ao consultar consumo.',
        codigo: err.codigo || err.code || 'consumo_indisponivel',
      },
      { status: 503 },
    )
  }
}
