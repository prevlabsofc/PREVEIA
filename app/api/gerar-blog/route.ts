/**
 * Geração de artigo de blog — Message Batches quando BATCH_IA_ENABLED=true.
 * Por padrão (UI interativa) roda síncrono com o mesmo helper.
 */

import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { MODELO_BLOG, executarOuEnfileirar } from '@/lib/ia/batches'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const SYSTEM = `Você escreve artigos jurídicos para o blog de escritórios previdenciaristas brasileiros.
Tom técnico acessível; cite só legislação/jurisprudência genérica conhecida (sem inventar números de processo).
Estrutura: introdução, desenvolvimento, conclusão. 500–800 palavras. Português BR. Sem markdown de cercas.`

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const ip = req.headers.get('x-forwarded-for') || 'unknown'
    if (!rateLimit(ip, 10, 60000)) {
      return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
    }

    const body = await req.json()
    const titulo = String(body.titulo || '').trim()
    if (!titulo) return Response.json({ error: 'Título obrigatório' }, { status: 400 })

    const asyncBatch = Boolean(body.asyncBatch)

    const result = await executarOuEnfileirar({
      acao: 'blog',
      userId: contexto.sessao.user.id,
      officeId: contexto.acesso.officeId,
      forceSync: !asyncBatch,
      items: [
        {
          customId: `blog-${Date.now()}`,
          system: SYSTEM,
          user: `Escreva um artigo jurídico completo sobre: "${titulo}". Voltado a advogados previdenciaristas.`,
          maxTokens: 3500,
          modelo: MODELO_BLOG,
        },
      ],
    })

    if (result.mode === 'batch') {
      return Response.json({ ok: true, pending: true, batchId: result.batchId })
    }

    return Response.json({
      ok: true,
      conteudo: result.results[0]?.text || '',
    })
  } catch (e: unknown) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro' },
      { status: 500 },
    )
  }
}
