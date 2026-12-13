/**
 * GET /api/indicacao/resumo — código, link e contadores do indicador.
 */

import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { resumoIndicacoes } from '@/lib/pagamentos/indicacao'
import {
  INDICACAO_DIAS_ARREPENDIMENTO,
  INDICACAO_LIMITE_RECOMPENSAS_MES,
  INDICACAO_RECOMPENSA,
} from '@/lib/pagamentos/constantes'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ error: 'Não autenticado' }, { status: 401 })
  }

  const resumo = await resumoIndicacoes(sessao.user.id)
  return Response.json({
    ...resumo,
    recompensa: INDICACAO_RECOMPENSA,
    diasArrependimento: INDICACAO_DIAS_ARREPENDIMENTO,
    limiteRecompensasMes: INDICACAO_LIMITE_RECOMPENSAS_MES,
  })
}
