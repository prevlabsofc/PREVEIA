/**
 * POST /api/lgpd/aceite-termos — grava versão, data/hora e IP do aceite.
 */

import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'
import { registrarAceiteTermos, TERMOS_VERSAO_ATUAL } from '@/lib/lgpd/termos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  let versao = TERMOS_VERSAO_ATUAL
  try {
    const body = (await req.json().catch(() => ({}))) as { versao?: string }
    if (typeof body.versao === 'string' && body.versao.trim()) {
      versao = body.versao.trim()
    }
  } catch {
    // body opcional
  }

  const ip = ipDaRequisicao(req)
  const result = await registrarAceiteTermos(sessao.supabase, sessao.user.id, {
    ip,
    versao,
  })

  if (!result.ok) {
    return Response.json(
      {
        ok: false,
        migrationPendente: result.migrationPendente === true,
        error: result.erro || 'Falha ao registrar aceite',
      },
      { status: result.migrationPendente ? 503 : 500 },
    )
  }

  return Response.json({
    ok: true,
    versao,
    aceito_em: new Date().toISOString(),
  })
}
