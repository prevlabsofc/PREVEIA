/**
 * Refina contrato/procuração gerados por modelo fixo com instruções do advogado.
 */

import Anthropic from '@anthropic-ai/sdk'
import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { MODELO_PRINCIPAL } from '@/lib/ia/models'
import { blocoCacheavel, headersCacheEstendido } from '@/lib/ia/cache'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'
import {
  checarEConsumirCota,
  respostaCotaEsgotada,
  type CotaErro,
} from '@/lib/planos/cota'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'
import { LIMITES_CHAMADA } from '@/lib/planos/limites'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const SYSTEM = `Você é advogado previdenciarista. Recebe um rascunho de CONTRATO DE HONORÁRIOS ou PROCURAÇÃO PARTICULAR já preenchido com dados reais.
Ajuste o texto conforme as instruções do advogado, mantendo formalidade, dados cadastrais e estrutura jurídica.
Não invente CPF, endereços ou valores. Não use placeholders em colchetes.
Honorários de sucumbência pertencem ao advogado (art. 23 EAOAB) e não entram na base cobrada do cliente.
Procuração é sempre PARTICULAR ad judicia et extra — nunca linguagem de tabelionato.
Responda somente com o texto integral do documento revisado, sem markdown de cercas.`

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }

    const ip = ipDaRequisicao(req)
    if (!rateLimit(ip, 15, 60000)) {
      return Response.json(
        { error: 'Muitas requisições. Tente novamente em 1 minuto.' },
        { status: 429 },
      )
    }

    const cota = await checarEConsumirCota({
      userId: contexto.sessao.user.id,
      officeId: contexto.acesso.officeId,
      tipo: 'contrato_ia',
      ip,
    })
    if (!cota.ok) return respostaCotaEsgotada(cota as CotaErro)

    const body = await req.json()
    const tipo = String(body.tipo || '').trim().toLowerCase()
    const textoBase = String(body.textoBase || '').trim()
    const instrucoes = String(body.instrucoes || '').trim()

    if (tipo !== 'contrato' && tipo !== 'procuracao') {
      return Response.json(
        { error: 'tipo deve ser "contrato" ou "procuracao"' },
        { status: 400 },
      )
    }
    if (!textoBase) {
      return Response.json({ error: 'textoBase vazio' }, { status: 400 })
    }
    if (!instrucoes) {
      return Response.json(
        { error: 'Informe instruções para personalização.' },
        { status: 400 },
      )
    }

    const apiKey = process.env.ANTHROPIC_API_KEY
    if (!apiKey) {
      return Response.json(
        { error: 'ANTHROPIC_API_KEY não configurada' },
        { status: 500 },
      )
    }

    const anthropic = new Anthropic({ apiKey })
    const userContent = `TIPO: ${tipo === 'procuracao' ? 'PROCURAÇÃO' : 'CONTRATO DE HONORÁRIOS'}

RASCUNHO (base — preserve dados):
${textoBase.slice(0, 48000)}

INSTRUÇÕES DO ADVOGADO:
${instrucoes.slice(0, 8000)}`

    const result = await anthropic.messages.create(
      {
        model: MODELO_PRINCIPAL,
        max_tokens: LIMITES_CHAMADA.maxTokensContratoIa,
        system: [blocoCacheavel(SYSTEM)],
        messages: [{ role: 'user', content: userContent }],
      },
      { headers: headersCacheEstendido() },
    )

    const texto = result.content
      .filter((b) => b.type === 'text')
      .map((b) => ('text' in b ? b.text : ''))
      .join('')
      .trim()

    const u = usageDeRespostaAnthropic(result.usage)
    void registrarIaUsage({
      userId: contexto.sessao.user.id,
      officeId: contexto.acesso.officeId,
      acao: tipo === 'procuracao' ? 'procuracao_ia' : 'contrato_ia',
      modelo: MODELO_PRINCIPAL,
      ...u,
      meta: { personalizar: true },
    })

    return Response.json({ texto: texto || textoBase })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro ao personalizar documento'
    return Response.json({ error: msg }, { status: 500 })
  }
}