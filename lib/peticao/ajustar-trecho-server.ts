import 'server-only'

import Anthropic from '@anthropic-ai/sdk'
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

/**
 * Regenera SÓ o trecho selecionado (parágrafo/seção), com contexto mínimo.
 * Consome MENSAGEM (não petição).
 */
export async function handleAjustarTrechoPeticao(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }

    const ip = ipDaRequisicao(req)
    if (!rateLimit(ip, 40, 60000)) {
      return Response.json(
        { error: 'Muitas requisições. Tente novamente em 1 minuto.' },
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
    const trecho = String(body.trecho || '').trim()
    const instrucao = String(body.instrucao || '').trim()
    const contextoMinimo = String(body.contextoMinimo || '').slice(0, 4000)
    const agentType = body.agentType ? String(body.agentType) : null

    if (!trecho) {
      return Response.json({ error: 'Selecione um trecho' }, { status: 400 })
    }
    if (!instrucao) {
      return Response.json({ error: 'Informe a instrução de ajuste' }, { status: 400 })
    }

    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
    const systemFixo = `Você ajusta APENAS a FORMA de trechos de petição previdenciária brasileira (ortografia, clareza, formatação, tom).
Reescreva APENAS o trecho abaixo conforme a instrução. Responda SÓ com o novo texto do trecho (sem aspas, sem explicação, sem o restante da peça).
Preserve marcadores <<<SECAO>>> / <<<SD_*>>> se existirem.
NÃO altere fundamento legal, números, datas, citações, nomes de partes, CPF/RG, valores, nem textos do advogado.
NÃO invente fatos. NÃO altere a Matriz V3 nem o conteúdo jurídico substancial.`
    const res = await anthropic.messages.create(
      {
        model: MODELO_PETICAO,
        max_tokens: LIMITES_CHAMADA.maxTokensTrecho,
        system: montarSystemComCache1h({ cacheable: systemFixo }),
        messages: [
          {
            role: 'user',
            content: `CONTEXTO MÍNIMO (só referência):
${contextoMinimo || '(não informado)'}

TIPO/AGENTE: ${agentType || 'peticao'}

INSTRUÇÃO:
${instrucao}

TRECHO ATUAL:
${trecho.slice(0, 6000)}`,
          },
        ],
      },
      { headers: headersCacheEstendido() },
    )

    const texto = res.content
      .filter((b) => b.type === 'text')
      .map((b) => ('text' in b ? b.text : ''))
      .join('')
      .trim()

    const u = usageDeRespostaAnthropic(res.usage)
    void registrarIaUsage({
      userId: contexto.sessao.user.id,
      officeId: contexto.acesso?.officeId ?? null,
      acao: 'peticao_trecho',
      modelo: MODELO_PETICAO,
      ...u,
      agentType,
    })

    const out = texto || trecho
    return Response.json({ trecho: out, texto: out })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro'
    return Response.json({ error: msg }, { status: 500 })
  }
}
