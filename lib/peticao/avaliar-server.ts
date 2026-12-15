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

/**
 * Timeout Anthropic — abaixo do AbortController do cliente (90s) e do maxDuration 300s.
 * Assim a rota responde JSON estruturado em vez de 502 cru do gateway.
 */
const TIMEOUT_AVALIACAO_MS = 75_000
/** Limite por pedaço enviado à IA (texto limpo, sem HTML). */
const MAX_CHARS_TEXTO_AVALIACAO = 28_000
const MAX_CHARS_ANEXOS_AVALIACAO = 6_000

function jsonErro(
  status: number,
  erro: string,
  codigo: string,
): Response {
  return Response.json({ ok: false, erro, codigo, error: erro }, { status })
}

/** Remove tags HTML e entidades — a IA deve avaliar texto puro. */
export function textoPeticaoLimpo(raw: string): string {
  return String(raw || '')
    .replace(/<\/(p|div|h[1-6]|li|br|tr)\s*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function cortarEmPartes(texto: string, maxChars: number): string[] {
  if (texto.length <= maxChars) return [texto]
  const partes: string[] = []
  let resto = texto
  while (resto.length > 0) {
    if (resto.length <= maxChars) {
      partes.push(resto)
      break
    }
    let corte = resto.lastIndexOf('\n\n', maxChars)
    if (corte < maxChars * 0.4) corte = resto.lastIndexOf('\n', maxChars)
    if (corte < maxChars * 0.4) corte = maxChars
    partes.push(resto.slice(0, corte).trim())
    resto = resto.slice(corte).trim()
    if (partes.length >= 3) {
      partes.push(`${resto.slice(0, maxChars)}\n\n[…texto truncado…]`)
      break
    }
  }
  return partes.filter(Boolean)
}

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
    return jsonErro(
      504,
      'A avaliação demorou demais. Tentar de novo',
      'timeout',
    )
  }
  if (msg.includes('ANTHROPIC_API_KEY')) {
    return jsonErro(503, 'Serviço de IA indisponível no momento.', 'ia_indisponivel')
  }
  if (Number.isFinite(statusSdk) && statusSdk >= 400 && statusSdk < 600) {
    return jsonErro(
      statusSdk === 429 ? 429 : 502,
      statusSdk === 429
        ? 'Muitas avaliações. Tente novamente em 1 minuto.'
        : 'Falha na chamada à IA. Tente novamente.',
      statusSdk === 429 ? 'rate_limit' : 'ia_upstream',
    )
  }
  console.error('[peticao-avaliar] codigo=excecao')
  return jsonErro(500, 'Erro na avaliação', 'excecao')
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
      return jsonErro(401, 'unauthorized', 'unauthorized')
    }
    const url = new URL(req.url)
    const documentId = url.searchParams.get('documentId')?.trim()
    if (!documentId) {
      return jsonErro(400, 'documentId obrigatório', 'document_id_obrigatorio')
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
      return jsonErro(500, 'Falha ao listar avaliações', 'listar_falha')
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
    return jsonErro(500, 'Erro ao listar avaliações', 'listar_excecao')
  }
}

export async function handleAvaliarPeticao(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) {
      return jsonErro(401, 'unauthorized', 'unauthorized')
    }

    const ip = ipDaRequisicao(req)
    if (!rateLimit(ip, 12, 60000)) {
      return jsonErro(
        429,
        'Muitas avaliações. Tente novamente em 1 minuto.',
        'rate_limit',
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
      return jsonErro(400, 'JSON inválido', 'body_invalido')
    }

    const mensagem = String(body.mensagem || '').trim()
    const modo: ModoAvaliacao =
      body.modo === 'juiz' || body.modo === 'inss' || body.modo === 'avaliar'
        ? body.modo
        : detectaPedidoAvaliacao(mensagem) || 'avaliar'

    let textoPeticao = String(body.textoPeticao || body.texto || '').trim()
    const anexosTexto = textoPeticaoLimpo(String(body.anexosTexto || ''))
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
        return jsonErro(carregado.status, carregado.error, 'documento')
      }
      textoPeticao = carregado.content
      agentType = agentType || carregado.agentType
    }

    textoPeticao = textoPeticaoLimpo(textoPeticao)

    if (!textoPeticao) {
      return jsonErro(
        400,
        'Informe o texto da peça ou um documentId com conteúdo.',
        'texto_obrigatorio',
      )
    }

    const versaoHash = hashVersaoConteudo(textoPeticao)
    const partes = cortarEmPartes(textoPeticao, MAX_CHARS_TEXTO_AVALIACAO)
    const anexosCtx =
      anexosTexto.length > MAX_CHARS_ANEXOS_AVALIACAO
        ? `${anexosTexto.slice(0, MAX_CHARS_ANEXOS_AVALIACAO)}\n\n[…anexos truncados…]`
        : anexosTexto

    const anthropic = clienteAnthropic()
    const system = montarSystemComCache1h({ cacheable: systemPromptAvaliacao(modo) })
    const maxTokens = Math.min(LIMITES_CHAMADA.maxTokensAnalise, 3500)

    let parsed: Record<string, unknown> | null = null
    let usageAcc = {
      inputTokens: 0,
      outputTokens: 0,
      cacheCreationTokens: 0,
      cacheReadTokens: 0,
    }

    for (let i = 0; i < partes.length; i++) {
      const textoCtx = partes[i]
      const multi =
        partes.length > 1
          ? `\n\n[PARTE ${i + 1}/${partes.length} da peça — avalie esta parte e mantenha o mesmo schema JSON; se houver partes anteriores, foque em sugestões desta parte.]`
          : ''

      const userContent = `MODO: ${modo}

DADOS DO CASO (JSON, pode estar incompleto):
${JSON.stringify(dadosCaso, null, 0).slice(0, 4000)}

AGENT_TYPE: ${agentType || 'não informado'}

TEXTO DA PEÇA (texto puro, sem HTML):${multi}
${textoCtx}

${anexosCtx && i === 0 ? `RESUMO/TEXTO DE ANEXOS LIDOS:\n${anexosCtx}` : i === 0 ? 'ANEXOS: nenhum texto adicional fornecido.' : ''}

PEDIDO DO ADVOGADO: ${mensagem || `Avaliar a peça (modo ${modo}).`}`

      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), TIMEOUT_AVALIACAO_MS)
      let result
      try {
        result = await anthropic.messages.create(
          {
            model: MODELO_PETICAO,
            max_tokens: maxTokens,
            system,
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
      usageAcc = {
        inputTokens: usageAcc.inputTokens + usage.inputTokens,
        outputTokens: usageAcc.outputTokens + usage.outputTokens,
        cacheCreationTokens:
          usageAcc.cacheCreationTokens + usage.cacheCreationTokens,
        cacheReadTokens: usageAcc.cacheReadTokens + usage.cacheReadTokens,
      }

      const raw = result.content
        .filter((b) => b.type === 'text')
        .map((b) => ('text' in b ? b.text : ''))
        .join('')
        .trim()

      const parteParsed = parseJsonAvaliacao(raw)
      if (!parteParsed) {
        console.error('[peticao-avaliar] codigo=parse_falha')
        return jsonErro(
          502,
          'Não foi possível interpretar a avaliação. Tente novamente.',
          'parse_falha',
        )
      }

      if (!parsed) {
        parsed = parteParsed
      } else {
        const prev: Record<string, unknown> = parsed
        const sugA: unknown[] = Array.isArray(prev.sugestoes)
          ? (prev.sugestoes as unknown[])
          : []
        const sugB: unknown[] = Array.isArray(parteParsed.sugestoes)
          ? (parteParsed.sugestoes as unknown[])
          : []
        parsed = {
          ...prev,
          sugestoes: [...sugA, ...sugB].slice(0, 8),
        }
      }

      // Uma parte basta para nota/riscos; partes extras só enriquecem sugestões de forma
      if (i === 0 && partes.length > 1 && Array.isArray(parsed.sugestoes) && parsed.sugestoes.length >= 5) {
        break
      }
    }

    void registrarIaUsage({
      userId: contexto.sessao.user.id,
      officeId: contexto.acesso.officeId,
      acao: 'analise',
      modelo: MODELO_PETICAO,
      documentId,
      agentType,
      ...usageAcc,
      meta: { funcao: 'avaliar_peticao', modo, partes: partes.length },
    })

    if (!parsed) {
      return jsonErro(502, 'Não foi possível interpretar a avaliação. Tente novamente.', 'parse_falha')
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
      ok: true,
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
