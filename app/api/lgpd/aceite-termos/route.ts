/**
 * POST /api/lgpd/aceite-termos — grava versão, data/hora e IP do aceite.
 */

import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'
import { registrarAceiteTermos, TERMOS_VERSAO_ATUAL } from '@/lib/lgpd/termos'
import { precisaReaceitarTermos } from '@/lib/lgpd/termos-cliente'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { data, error } = await sessao.supabase
    .from('lawyers')
    .select('termos_versao, termos_aceito_em')
    .eq('id', sessao.user.id)
    .maybeSingle()

  if (error) {
    if (/termos_versao|does not exist|schema cache|Could not find/i.test(error.message)) {
      return Response.json({
        ok: true,
        migrationPendente: true,
        versaoAtual: TERMOS_VERSAO_ATUAL,
        versaoAceita: null,
        precisaReaceitar: false,
      })
    }
    return Response.json({ error: error.message }, { status: 500 })
  }

  const versaoAceita =
    data && typeof (data as { termos_versao?: string | null }).termos_versao === 'string'
      ? (data as { termos_versao: string }).termos_versao
      : null
  const aceitoEm =
    data && typeof (data as { termos_aceito_em?: string | null }).termos_aceito_em === 'string'
      ? (data as { termos_aceito_em: string }).termos_aceito_em
      : null

  return Response.json({
    ok: true,
    versaoAtual: TERMOS_VERSAO_ATUAL,
    versaoAceita,
    aceitoEm,
    precisaReaceitar: precisaReaceitarTermos(versaoAceita, TERMOS_VERSAO_ATUAL),
  })
}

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
