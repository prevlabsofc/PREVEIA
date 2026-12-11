/**
 * POST — grava aprendizado a partir de correção (aplicar/descartar) ou modelo.
 * Chamado pelo cliente (assistente) e por fluxos internos.
 */

import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  aprenderComModeloPessoal,
  aprenderCorrecao,
} from '@/lib/ia/memoria'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const ip = req.headers.get('x-forwarded-for') || 'unknown'
    if (!rateLimit(`ia-mem-apr:${ip}`, 40, 60000)) {
      return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
    }

    const { sessao, acesso } = contexto
    const body = (await req.json()) as {
      origem?: 'correcao' | 'modelo'
      aprovada?: boolean
      titulo?: string
      trecho_atual?: string
      trecho_proposto?: string
      tipo_peca?: string
      beneficio?: string
      modelo_id?: string
      nome_modelo?: string
      preview_texto?: string
      usos_count?: number
    }

    if (body.origem === 'modelo' && body.modelo_id) {
      await aprenderComModeloPessoal(sessao.supabase, {
        lawyerId: sessao.user.id,
        officeId: acesso.officeId,
        modeloId: body.modelo_id,
        nomeModelo: body.nome_modelo || 'Modelo pessoal',
        tipoPeca: body.tipo_peca || null,
        beneficio: body.beneficio || null,
        previewTexto: body.preview_texto || null,
        usosCount: body.usos_count,
      })
      return Response.json({ ok: true })
    }

    // padrão: correção
    await aprenderCorrecao(sessao.supabase, {
      lawyerId: sessao.user.id,
      officeId: acesso.officeId,
      aprovada: body.aprovada !== false,
      titulo: body.titulo || 'correção',
      trechoAtual: body.trecho_atual || null,
      trechoProposto: body.trecho_proposto || null,
      tipoPeca: body.tipo_peca || null,
      beneficio: body.beneficio || null,
    })
    return Response.json({ ok: true })
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'erro' },
      { status: 500 },
    )
  }
}
