/**
 * POST /api/indicacao/registrar — vincula o usuário logado a um código (cadastro).
 */

import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { registrarIndicacaoNoCadastro } from '@/lib/pagamentos/indicacao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function remoteIp(req: Request): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    ''
  )
}

export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ error: 'Não autenticado' }, { status: 401 })
  }

  const body = (await req.json().catch(() => ({}))) as {
    codigo?: string
    dispositivoExtra?: string
  }
  const codigo = String(body.codigo || '').trim()
  if (!codigo) {
    return Response.json({ error: 'codigo_obrigatorio' }, { status: 400 })
  }

  const result = await registrarIndicacaoNoCadastro({
    codigo,
    indicadoId: sessao.user.id,
    ip: remoteIp(req) || null,
    userAgent: req.headers.get('user-agent'),
    dispositivoExtra: body.dispositivoExtra
      ? String(body.dispositivoExtra).slice(0, 120)
      : null,
  })

  if (!result.ok) {
    const status =
      result.error === 'codigo_nao_encontrado' ||
      result.error === 'codigo_invalido'
        ? 404
        : result.error === 'autoindicacao'
          ? 400
          : result.error === 'migration_pendente'
            ? 503
            : 400
    return Response.json({ error: result.error }, { status })
  }

  return Response.json({ ok: true, status: result.status })
}
