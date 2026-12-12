import Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { MODELO_PETICAO } from '@/lib/ia/modelos'
import { headersCacheEstendido, montarSystemComCache1h } from '@/lib/ia/cache'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'
import {
  checarEConsumirCota,
  respostaCotaEsgotada,
  type CotaErro,
} from '@/lib/planos/cota'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'
import { LIMITES_CHAMADA } from '@/lib/planos/limites'
import {
  detectaPedidoAvaliacao,
  hashVersaoConteudo,
  normalizarAvaliacao,
  parseJsonAvaliacao,
  systemPromptAvaliacao,
  type AvaliacaoPeca,
  type HistoricoAvaliacaoResumo,
  type ModoAvaliacao,
} from '@/lib/ia/avaliacao-peca'
import { carregarMembrosEscritorio } from '@/lib/equipe'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

/**
 * POST — avalia a peça sob demanda.
 * Body: { textoPeticao?, documentId?, modo?, mensagem?, anexosTexto?, agentType?, dadosCaso?, salvar? }
 * GET  — ?documentId=… lista histórico resumido (para comparar notas).
 */
export async function GET(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }
    const url = new URL(req.url)
    const documentId = url.searchParams.get('documentId')?.trim()
    if (!documentId) {
      return Response.json({ error: 'documentId obrigatório' }, { status: 400 })
    }

    const { data, error } = await contexto.sessao.supabase
      .from('document_avaliacoes')
      .select('id, created_at, nota_geral, forca_geral, modo, versao_hash')
      .eq('document_id', documentId)
      .order('created_at', { ascending: false })
      .limit(20)

    if (error) {
      if (/document_avaliacoes|schema cache|does not exist/i.test(error.message)) {
        return Response.json({ historico: [] as HistoricoAvaliacaoResumo[], migrationPendente: true })
      }
      return Response.json({ error: error.message }, { status: 500 })
    }

    const historico: HistoricoAvaliacaoResumo[] = (data || []).map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      notaGeral: Number(r.nota_geral),
      forcaGeral: r.forca_geral as HistoricoAvaliacaoResumo['forcaGeral'],
      modo: r.modo as ModoAvaliacao,
      versaoHash: r.versao_hash || '',
    }))

    let comparacao: string | null = null
    if (historico.length >= 2) {
      const atual = historico[0].notaGeral
      const anterior = historico[1].notaGeral
      if (atual !== anterior) {
        const verb = atual > anterior ? 'subiu' : 'caiu'
        comparacao = `Nota ${verb} de ${fmtNota(anterior)} para ${fmtNota(atual)}`
      } else {
        comparacao = `Nota manteve-se em ${fmtNota(atual)}`
      }
    }

    return Response.json({ historico, comparacao })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro ao listar avaliações'
    return Response.json({ error: msg }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }

    const ip = ipDaRequisicao(req)
    if (!rateLimit(ip, 12, 60000)) {
      return Response.json(
        { error: 'Muitas avaliações. Tente novamente em 1 minuto.' },
        { status: 429 },
      )
    }

    const cota = await checarEConsumirCota({
      userId: contexto.sessao.user.id,
      officeId: contexto.acesso.officeId,
      tipo: 'mensagem',
      ip,
    })
    if (!cota.ok) return respostaCotaEsgotada(cota as CotaErro)

    const body = await req.json()
    const mensagem = String(body.mensagem || '').trim()
    let modo: ModoAvaliacao =
      body.modo === 'juiz' || body.modo === 'inss' || body.modo === 'avaliar'
        ? body.modo
        : detectaPedidoAvaliacao(mensagem) || 'avaliar'

    let textoPeticao = String(body.textoPeticao || body.texto || '').trim()
    const anexosTexto = String(body.anexosTexto || '').trim()
    const documentId = body.documentId ? String(body.documentId).trim() : null
    let agentType = body.agentType ? String(body.agentType) : null
    const dadosCaso = body.dadosCaso && typeof body.dadosCaso === 'object' ? body.dadosCaso : {}
    const salvar = body.salvar !== false

    if (documentId && !textoPeticao) {
      const carregado = await carregarDocumento(
        contexto.sessao.supabase,
        contexto.sessao.user.id,
        contexto.acesso.officeId,
        documentId,
      )
      if (!carregado.ok) {
        return Response.json({ error: carregado.error }, { status: carregado.status })
      }
      textoPeticao = carregado.content
      agentType = agentType || carregado.agentType
    }

    if (!textoPeticao) {
      return Response.json(
        { error: 'Informe o texto da peça ou um documentId com conteúdo.' },
        { status: 400 },
      )
    }

    const versaoHash = hashVersaoConteudo(textoPeticao)
    const textoCtx =
      textoPeticao.length > 52000
        ? `${textoPeticao.slice(0, 52000)}\n\n[…texto truncado…]`
        : textoPeticao
    const anexosCtx =
      anexosTexto.length > 12000
        ? `${anexosTexto.slice(0, 12000)}\n\n[…anexos truncados…]`
        : anexosTexto

    const userContent = `MODO: ${modo}

DADOS DO CASO (JSON, pode estar incompleto):
${JSON.stringify(dadosCaso, null, 0).slice(0, 4000)}

AGENT_TYPE: ${agentType || 'não informado'}

TEXTO COMPLETO DA PEÇA:
${textoCtx}

${anexosCtx ? `RESUMO/TEXTO DE ANEXOS LIDOS:\n${anexosCtx}` : 'ANEXOS: nenhum texto adicional fornecido.'}

PEDIDO DO ADVOGADO: ${mensagem || `Avaliar a peça (modo ${modo}).`}`

    const result = await anthropic.messages.create(
      {
        model: MODELO_PETICAO,
        max_tokens: LIMITES_CHAMADA.maxTokensAnalise,
        system: montarSystemComCache1h({ cacheable: systemPromptAvaliacao(modo) }),
        messages: [{ role: 'user', content: userContent }],
      },
      { headers: headersCacheEstendido() },
    )

    const usage = usageDeRespostaAnthropic(result.usage)
    void registrarIaUsage({
      userId: contexto.sessao.user.id,
      officeId: contexto.acesso.officeId,
      acao: 'analise',
      modelo: MODELO_PETICAO,
      documentId,
      agentType,
      ...usage,
      meta: { funcao: 'avaliar_peticao', modo },
    })

    const raw = result.content
      .filter((b) => b.type === 'text')
      .map((b) => ('text' in b ? b.text : ''))
      .join('')
      .trim()

    const parsed = parseJsonAvaliacao(raw)
    if (!parsed) {
      return Response.json(
        { error: 'Não foi possível interpretar a avaliação. Tente novamente.' },
        { status: 502 },
      )
    }

    let avaliacao = normalizarAvaliacao(parsed, {
      modo,
      documentId,
      versaoHash,
      agentType,
    })

    let historicoAnterior: HistoricoAvaliacaoResumo | null = null
    let comparacao: string | null = null

    if (salvar && documentId) {
      const gravado = await gravarAvaliacao({
        supabase: contexto.sessao.supabase,
        lawyerId: contexto.sessao.user.id,
        officeId: contexto.acesso.officeId,
        documentId,
        avaliacao,
      })
      if (gravado.id) {
        avaliacao = { ...avaliacao, id: gravado.id }
      }
      historicoAnterior = gravado.anterior
      if (historicoAnterior) {
        const a = historicoAnterior.notaGeral
        const b = avaliacao.notaGeral
        if (a !== b) {
          comparacao = `Nota ${b > a ? 'subiu' : 'caiu'} de ${fmtNota(a)} para ${fmtNota(b)}`
        }
      }
    }

    return Response.json({
      avaliacao,
      comparacao,
      historicoAnterior,
      disclaimer:
        modo === 'juiz'
          ? 'Simulação para apoio. Não é previsão de resultado.'
          : null,
    })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro na avaliação'
    return Response.json({ error: msg }, { status: 500 })
  }
}

function fmtNota(n: number): string {
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

async function carregarDocumento(
  supabase: SupabaseClient,
  userId: string,
  officeId: string | null,
  documentId: string,
): Promise<
  | { ok: true; content: string; agentType: string | null }
  | { ok: false; error: string; status: number }
> {
  const membros = await carregarMembrosEscritorio(
    supabase,
    userId,
    officeId ? [officeId] : null,
  )
  const ids = membros.map((m) => m.id)
  if (!ids.includes(userId)) ids.push(userId)

  const { data, error } = await supabase
    .from('documents')
    .select('id, content, agent_type, lawyer_id')
    .eq('id', documentId)
    .maybeSingle()

  if (error) return { ok: false, error: error.message, status: 500 }
  if (!data) return { ok: false, error: 'Documento não encontrado', status: 404 }
  if (!ids.includes(data.lawyer_id)) {
    return { ok: false, error: 'Sem permissão para este documento', status: 403 }
  }
  const content = String(data.content || '').trim()
  if (!content) {
    return { ok: false, error: 'Documento sem texto para avaliar', status: 400 }
  }
  return { ok: true, content, agentType: data.agent_type || null }
}

async function gravarAvaliacao(opts: {
  supabase: SupabaseClient
  lawyerId: string
  officeId: string | null
  documentId: string
  avaliacao: AvaliacaoPeca
}): Promise<{ id: string | null; anterior: HistoricoAvaliacaoResumo | null }> {
  const { data: prev } = await opts.supabase
    .from('document_avaliacoes')
    .select('id, created_at, nota_geral, forca_geral, modo, versao_hash')
    .eq('document_id', opts.documentId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const anterior: HistoricoAvaliacaoResumo | null = prev
    ? {
        id: prev.id,
        createdAt: prev.created_at,
        notaGeral: Number(prev.nota_geral),
        forcaGeral: prev.forca_geral as HistoricoAvaliacaoResumo['forcaGeral'],
        modo: prev.modo as ModoAvaliacao,
        versaoHash: prev.versao_hash || '',
      }
    : null

  const { data, error } = await opts.supabase
    .from('document_avaliacoes')
    .insert({
      document_id: opts.documentId,
      lawyer_id: opts.lawyerId,
      office_id: opts.officeId,
      modo: opts.avaliacao.modo,
      nota_geral: opts.avaliacao.notaGeral,
      forca_geral: opts.avaliacao.forcaGeral,
      versao_hash: opts.avaliacao.versaoHash,
      agent_type: opts.avaliacao.agentType,
      payload: opts.avaliacao,
    })
    .select('id')
    .maybeSingle()

  if (error) {
    if (!/document_avaliacoes|schema cache|does not exist/i.test(error.message)) {
      console.warn('[peticao-avaliar] gravar:', error.message)
    }
    return { id: null, anterior }
  }
  return { id: data?.id || null, anterior }
}
