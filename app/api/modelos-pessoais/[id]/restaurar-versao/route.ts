/**
 * POST — volta o modelo para o conteúdo de uma versão anterior
 * (cria nova versão; não apaga o histórico).
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  listarVersoesModelo,
  obterModeloPessoal,
  restaurarVersaoModelo,
} from '@/lib/modelos-pessoais/repositorio'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const { id } = await ctx.params
    const { sessao } = contexto
    const { supabase, user } = sessao

    const body = (await req.json()) as { versao?: number; versaoId?: string }
    const { data: modelo, error } = await obterModeloPessoal(supabase, id)
    if (error || !modelo) {
      return Response.json({ error: error || 'Modelo não encontrado' }, { status: 404 })
    }

    const autor = modelo.autor_id || modelo.lawyer_id
    if (autor !== user.id) {
      return Response.json({ error: 'Só o autor pode restaurar versões.' }, { status: 403 })
    }

    const versoes = await listarVersoesModelo(supabase, id)
    if (versoes.error) return Response.json({ error: versoes.error }, { status: 500 })

    const alvo = versoes.data.find((v) =>
      body.versaoId ? v.id === body.versaoId : v.versao === Number(body.versao),
    )
    if (!alvo) {
      return Response.json({ error: 'Versão não encontrada no histórico.' }, { status: 404 })
    }

    if (alvo.versao === modelo.versao) {
      return Response.json({ error: 'Esta já é a versão atual.' }, { status: 400 })
    }

    const result = await restaurarVersaoModelo(supabase, {
      modelo,
      versaoAlvo: alvo,
      autorId: user.id,
    })
    if (result.error || !result.modelo) {
      return Response.json({ error: result.error || 'Falha no rollback' }, { status: 500 })
    }

    return Response.json({
      modelo: result.modelo,
      mensagem: `Voltou para o conteúdo da versão ${alvo.versao} (agora v${result.modelo.versao}).`,
    })
  } catch (e: unknown) {
    console.error('[modelos-pessoais/restaurar-versao]', e)
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro ao restaurar versão' },
      { status: 500 },
    )
  }
}
