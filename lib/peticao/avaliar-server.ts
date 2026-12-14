import 'server-only'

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

/** Timeout da chamada Anthropic — abaixo do maxDuration 300s da rota (Hobby). */
const TIMEOUT_AVALIACAO_MS = 240_000
/** Limite de chars da peça enviada à IA (reduz risco de timeout / payload). */
const MAX_CHARS_TEXTO_AVALIACAO = 40_000
const MAX_CHARS_ANEXOS_AVALIACAO = 8_000

function clienteAnthropic(): Anthropic {
  const key = process.env.ANTHROPIC_API_KEY?.trim()
  if (!key) {
    throw new Error('ANTHROPIC_API_KEY ausente')
  }
  return new Anthropic({ apiKey: key, timeout: TIMEOUT_AVALIACAO_MS })
}

function erroIaParaResposta(e: unknown): Response {
  const msg = e instanceof Error ? e.message : 'Erro na avaliação'
  const nome = e instanceof Error ? e.name : ''
  const statusSdk =
    e && typeof e === 'object' && 'status' in e
      ? Number((e as { status?: unknown }).status)
      : NaN

  if (
    nome === 'AbortError' ||
    /timeout|timed out|aborted|deadline/i.test(msg)
  ) {
    return Response.json(
      { error: 'A avaliação demorou demais. Tente novamente.' },
      { status: 504 },
    )
  }
  if (msg.includes('ANTHROPIC_API_KEY')) {
    return Response.json(
      { error: 'Serviço de IA indisponível no momento.' },
      { status: 503 },
    )
  }
  if (Number.isFinite(statusSdk) && statusSdk >= 400 && statusSdk < 600) {
    return Response.json(
      { error: 'Falha na chamada à IA. Tente novamente.' },
      { status: statusSdk === 429 ? 429 : 502 },
    )
  }
  return Response.json({ error: 'Erro na avaliação' }, { status: 500 })
}

/**
 * POST — avalia a peça sob demanda.
 * Body: { textoPeticao?, documentId?, modo?, mensagem?, anexosTexto?, agentType?, dadosCaso?, salvar? }
 * GET  — ?documentId=… lista histórico resumido (para comparar notas).
 */
export async function handleListarAvaliacoesPeticao(req: Request) {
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
      return Response.json({ error: 'Falha ao listar avaliações' }, { status: 500 })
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
  } catch {
    return Response.json({ error: 'Erro ao listar avaliações' }, { status: 500 })
  }
}

export async function handleAvaliarPeticao(req: Request) {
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

    let body: Record<string, unknown>
    try {
      body = (await req.json()) as Record<string, unknown>
    } catch {
      return Response.json({ error: 'JSON inválido' }, { status: 400 })
    }

    const mensagem = String(body.mensagem || '').trim()
    const modo: ModoAvaliacao =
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
      textoPeticao.length > MAX_CHARS_TEXTO_AVALIACAO
        ? `${textoPeticao.slice(0, MAX_CHARS_TEXTO_AVALIACAO)}\n\n[…texto truncado…]`
        : textoPeticao
    const anexosCtx =
      anexosTexto.length > MAX_CHARS_ANEXOS_AVALIACAO
        ? `${anexosTexto.slice(0, MAX_CHARS_ANEXOS_AVALIACAO)}\n\n[…anexos truncados…]`
        : anexosTexto

    const userContent = `MODO: ${modo}

DADOS DO CASO (JSON, pode estar incompleto):
${JSON.stringify(dadosCaso, null, 0).slice(0, 4000)}

AGENT_TYPE: ${agentType || 'não informado'}

TEXTO COMPLETO DA PEÇA:
${textoCtx}

${anexosCtx ? `RESUMO/TEXTO DE ANEXOS LIDOS:\n${anexosCtx}` : 'ANEXOS: nenhum texto adicional fornecido.'}

PEDIDO DO ADVOGADO: ${mensagem || `Avaliar a peça (modo ${modo}).`}`

    const anthropic = clienteAnthropic()
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_AVALIACAO_MS)

    let result
    try {
      result = await anthropic.messages.create(
        {
          model: MODELO_PETICAO,
          max_tokens: Math.min(LIMITES_CHAMADA.maxTokensAnalise, 4500),
          system: montarSystemComCache1h({ cacheable: systemPromptAvaliacao(modo) }),
          messages: [{ role: 'user', content: userContent }],
        },
        {
          headers: headersCacheEstendido(),
          signal: controller.signal,
          timeout: TIMEOUT_AVALIACAO_MS,
        },
      )
    } catch (e: unknown) {
      return erroIaParaResposta(e)
    } finally {
      clearTimeout(timer)
    }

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
    return erroIaParaResposta(e)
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
