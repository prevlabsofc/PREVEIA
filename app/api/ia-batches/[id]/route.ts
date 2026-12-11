import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  resultadosMessageBatch,
  statusMessageBatch,
  type BatchResultItem,
} from '@/lib/ia/batches'
import { registrarIaUsage } from '@/lib/ia/usage'
import type { IaAcao } from '@/lib/ia/usage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ACOES_BATCH = new Set<string>(['blog', 'newsletter', 'jurisprudencia'])

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { id: batchId } = await ctx.params
  if (!batchId?.trim()) {
    return Response.json({ error: 'batch_id obrigatório' }, { status: 400 })
  }

  const url = new URL(req.url)
  const acaoParam = url.searchParams.get('acao') || 'outro'
  const acao = (ACOES_BATCH.has(acaoParam) ? acaoParam : 'outro') as IaAcao

  try {
    const status = await statusMessageBatch(batchId)
    const processingStatus = status.processing_status

    if (processingStatus !== 'ended') {
      return Response.json({
        batchId,
        status: processingStatus,
        pending: true,
        requestCounts: status.request_counts,
      })
    }

    let results: BatchResultItem[] = []
    try {
      results = await resultadosMessageBatch(batchId)
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Falha ao ler resultados'
      return Response.json({ error: msg, status: processingStatus }, { status: 502 })
    }

    const { sessao } = contexto
    for (const r of results) {
      if (r.erro || !r.model) continue
      void registrarIaUsage({
        userId: sessao.user.id,
        acao,
        modelo: r.model,
        inputTokens: r.inputTokens ?? 0,
        outputTokens: r.outputTokens ?? 0,
        cacheCreationTokens: r.cacheCreationTokens,
        cacheReadTokens: r.cacheReadTokens,
        meta: { batchId, customId: r.customId, batchCompleted: true },
      })
    }

    return Response.json({
      batchId,
      status: processingStatus,
      pending: false,
      results: results.map((r) => ({
        customId: r.customId,
        text: r.text,
        erro: r.erro,
      })),
    })
  } catch (e: unknown) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'erro' },
      { status: 500 },
    )
  }
}