import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { registrarFeedbackAvaliacaoNaMemoria } from '@/lib/ia/avaliacao-memoria'
import type { AvaliacaoPeca, SugestaoMelhoria } from '@/lib/ia/avaliacao-peca'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST — registra Aplicar/Ignorar de uma sugestão da avaliação.
 * Nunca altera o texto da peça (isso é feito no cliente).
 * Body: { avaliacaoId, sugestaoId, acao: 'aplicada'|'ignorada', sugestao?, agentType? }
 */
export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const avaliacaoId = String(body.avaliacaoId || '').trim()
    const sugestaoId = String(body.sugestaoId || '').trim()
    const acao = body.acao === 'aplicada' || body.acao === 'ignorada' ? body.acao : null
    if (!avaliacaoId || !sugestaoId || !acao) {
      return Response.json(
        { error: 'avaliacaoId, sugestaoId e acao (aplicada|ignorada) são obrigatórios' },
        { status: 400 },
      )
    }

    const { data: row, error } = await contexto.sessao.supabase
      .from('document_avaliacoes')
      .select('id, lawyer_id, payload, sugestoes_aplicadas, sugestoes_ignoradas, agent_type')
      .eq('id', avaliacaoId)
      .maybeSingle()

    if (error) {
      if (/document_avaliacoes|schema cache|does not exist/i.test(error.message)) {
        // Ainda assim tenta memória se a sugestão veio no body
        await tentarMemoriaSemLinha(contexto, body, acao)
        return Response.json({ ok: true, migrationPendente: true })
      }
      return Response.json({ error: error.message }, { status: 500 })
    }
    if (!row) {
      return Response.json({ error: 'Avaliação não encontrada' }, { status: 404 })
    }
    if (row.lawyer_id !== contexto.sessao.user.id) {
      return Response.json({ error: 'Sem permissão' }, { status: 403 })
    }

    const aplicadas = new Set<string>(row.sugestoes_aplicadas || [])
    const ignoradas = new Set<string>(row.sugestoes_ignoradas || [])
    if (acao === 'aplicada') {
      aplicadas.add(sugestaoId)
      ignoradas.delete(sugestaoId)
    } else {
      ignoradas.add(sugestaoId)
      aplicadas.delete(sugestaoId)
    }

    const payload = (row.payload || {}) as AvaliacaoPeca
    const sugestoes = Array.isArray(payload.sugestoes) ? payload.sugestoes : []
    const atualizadas = sugestoes.map((s) =>
      s.id === sugestaoId ? { ...s, status: acao } : s,
    )
    const nextPayload = { ...payload, sugestoes: atualizadas }

    const { error: upErr } = await contexto.sessao.supabase
      .from('document_avaliacoes')
      .update({
        sugestoes_aplicadas: Array.from(aplicadas),
        sugestoes_ignoradas: Array.from(ignoradas),
        payload: nextPayload,
      })
      .eq('id', avaliacaoId)

    if (upErr) {
      return Response.json({ error: upErr.message }, { status: 500 })
    }

    const sugestaoBody =
      body.sugestao && typeof body.sugestao === 'object'
        ? (body.sugestao as Record<string, unknown>)
        : null
    const categoriaRaw = String(sugestaoBody?.categoria || '').toLowerCase()
    const sugestao: SugestaoMelhoria | undefined =
      atualizadas.find((s) => s.id === sugestaoId) ||
      (sugestaoBody
        ? {
            id: sugestaoId,
            titulo: String(sugestaoBody.titulo || ''),
            atual: String(sugestaoBody.atual || ''),
            proposto: String(sugestaoBody.proposto || ''),
            status: acao,
            categoria: categoriaRaw === 'merito' ? 'merito' : 'forma',
          }
        : undefined)

    if (sugestao) {
      await registrarFeedbackAvaliacaoNaMemoria({
        supabase: contexto.sessao.supabase,
        lawyerId: contexto.sessao.user.id,
        officeId: contexto.acesso.officeId,
        acao,
        sugestao,
        agentType: row.agent_type || body.agentType || null,
      })
    }

    return Response.json({ ok: true })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro no feedback'
    return Response.json({ error: msg }, { status: 500 })
  }
}

async function tentarMemoriaSemLinha(
  contexto: NonNullable<Awaited<ReturnType<typeof sessaoComAcesso>>>,
  body: Record<string, unknown>,
  acao: 'aplicada' | 'ignorada',
) {
  const s = body.sugestao && typeof body.sugestao === 'object' ? (body.sugestao as Record<string, unknown>) : null
  if (!s) return
  await registrarFeedbackAvaliacaoNaMemoria({
    supabase: contexto.sessao.supabase,
    lawyerId: contexto.sessao.user.id,
    officeId: contexto.acesso.officeId,
    acao,
    sugestao: {
      titulo: String(s.titulo || ''),
      atual: String(s.atual || ''),
      proposto: String(s.proposto || ''),
    },
    agentType: body.agentType ? String(body.agentType) : null,
  })
}
