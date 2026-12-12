/**
 * POST /api/analise-previdenciaria
 * Gera parecer técnico (modo sonnet ou híbrido via offices.peticao_modo).
 * Resposta: stream de texto puro (compatível com a página atual).
 */

import Anthropic from '@anthropic-ai/sdk'
import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { gerarAnalisePrevidenciaria, type EntradaAnalise } from '@/lib/ia/analise'
import {
  checarEConsumirCota,
  respostaCotaEsgotada,
  type CotaErro,
} from '@/lib/planos/cota'
import {
  checarRateMensagensUsuario,
  ipDaRequisicao,
} from '@/lib/planos/anti-abuso'
import { obterPerfilAdvogado } from '@/lib/perfil/obterPerfilAdvogado'
import { createAdminClient } from '@/lib/supabase/admin'
import type { VinculoCnis } from '@/lib/calculos-previdenciarios'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

function numOrNull(v: unknown): number | null {
  if (v == null || v === '') return null
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

function parseVinculos(raw: unknown): VinculoCnis[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null
  const out: VinculoCnis[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const o = item as Record<string, unknown>
    const inicio = o.inicio != null ? String(o.inicio) : ''
    if (!inicio) continue
    out.push({
      inicio,
      fim: o.fim != null && o.fim !== '' ? String(o.fim) : null,
      rotulo: o.rotulo != null ? String(o.rotulo) : null,
      contaCarencia: o.contaCarencia !== false,
      contaTempo: o.contaTempo !== false,
    })
  }
  return out.length ? out : null
}

function parseEntrada(body: Record<string, unknown>): EntradaAnalise | null {
  const tipoBeneficio = String(body.tipoBeneficio || '').trim()
  if (!tipoBeneficio) return null

  const zonaRaw = String(body.zona || '').toLowerCase()
  const zona =
    zonaRaw === 'rural' || zonaRaw === 'urbana'
      ? (zonaRaw as 'rural' | 'urbana')
      : null

  const sexoRaw = String(body.sexo || '').toUpperCase()
  const sexo = sexoRaw === 'M' || sexoRaw === 'F' ? sexoRaw : null

  return {
    tipoBeneficio,
    dataNascimento: body.dataNascimento ? String(body.dataNascimento) : null,
    dataRequerimento: body.dataRequerimento ? String(body.dataRequerimento) : null,
    tempoContribuicaoTexto: body.tempoContribuicao
      ? String(body.tempoContribuicao)
      : null,
    rendaFamiliar: numOrNull(body.rendaFamiliar),
    situacaoAtual: body.situacaoAtual ? String(body.situacaoAtual) : null,
    observacoes: body.observacoes ? String(body.observacoes) : null,
    clienteNome: body.clienteNome ? String(body.clienteNome) : null,
    clienteCpf: body.clienteCpf ? String(body.clienteCpf) : null,
    zona,
    profissao: body.profissao ? String(body.profissao) : null,
    sexo,
    vinculos: parseVinculos(body.vinculos),
    peticoesAnteriores: numOrNull(body.peticoesAnteriores) ?? 0,
  }
}

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }

    const ip = ipDaRequisicao(req)
    if (!rateLimit(ip, 20, 60000)) {
      return Response.json(
        { error: 'Muitas requisições. Tente novamente em 1 minuto.' },
        { status: 429 },
      )
    }

    const userId = contexto.sessao.user.id
    const headerOffice = (req.headers.get('x-office-id') || '').trim() || null
    let officeId = contexto.acesso.officeId

    try {
      const admin = createAdminClient()
      const perfil = await obterPerfilAdvogado(userId, {
        supabase: admin,
        officeIdPreferido: headerOffice || officeId,
        email: contexto.sessao.user.email,
        name:
          (contexto.sessao.user.user_metadata?.full_name as string) ||
          (contexto.sessao.user.user_metadata?.name as string) ||
          contexto.acesso.nome,
      })
      officeId = perfil.officeId
    } catch (e) {
      const err = e as Error & { codigo?: string }
      console.error('[analise-previdenciaria] perfil:', err.codigo || err.message)
    }

    const rate = await checarRateMensagensUsuario(userId)
    if (!rate.ok) {
      return Response.json(
        {
          error: 'rate_mensagens',
          message: rate.message,
        },
        { status: 429 },
      )
    }

    const cota = await checarEConsumirCota({
      userId,
      officeId,
      tipo: 'mensagem',
      ip,
    })
    if (!cota.ok) {
      const err = cota as CotaErro
      if (
        err.codigo === 'cota_indisponivel' ||
        err.codigo === 'config_ausente' ||
        /perfil/i.test(err.message)
      ) {
        return Response.json(
          {
            error: 'perfil_indisponivel',
            message:
              'Não foi possível processar a análise agora. Complete seu perfil e tente novamente.',
          },
          { status: 503 },
        )
      }
      return respostaCotaEsgotada(err, userId)
    }

    const body = (await req.json()) as Record<string, unknown>
    const entrada = parseEntrada(body)
    if (!entrada) {
      return Response.json(
        { error: 'Informe o tipo de benefício.' },
        { status: 400 },
      )
    }

    const encoder = new TextEncoder()
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          const resultado = await gerarAnalisePrevidenciaria({
            anthropic,
            entrada,
            userId,
            officeId,
            onDelta: (chunk) => {
              controller.enqueue(encoder.encode(chunk))
            },
          })
          if (!resultado.texto.trim()) {
            controller.enqueue(
              encoder.encode(
                'Não foi possível gerar o parecer. Tente novamente.',
              ),
            )
          } else {
            const { trackServerEvent } = await import('@/lib/analytics/server')
            trackServerEvent(userId, 'analise_gerada', { ok: true })
          }
          controller.close()
        } catch (e) {
          const msg =
            e instanceof Error ? e.message : 'Erro ao gerar análise'
          console.error('[analise-previdenciaria]', msg)
          const { captureException } = await import('@/lib/monitoring/sentry')
          captureException(e, { tags: { rota: 'analise_previdenciaria_stream' } })
          try {
            controller.enqueue(
              encoder.encode(`\n\n[Erro] ${msg}`),
            )
          } catch {
            // stream já fechado
          }
          controller.close()
        }
      },
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    })
  } catch (e) {
    console.error('[analise-previdenciaria]', e)
    const { captureException } = await import('@/lib/monitoring/sentry')
    captureException(e, { tags: { rota: 'analise_previdenciaria' } })
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro interno' },
      { status: 500 },
    )
  }
}
