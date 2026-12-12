/**
 * Revisão Sonnet (toda petição — risco mínimo):
 * pedidos × fundamentação, contradições, tese inadequada.
 */

import Anthropic from '@anthropic-ai/sdk'
import { MODELO_PETICAO } from '@/lib/ia/modelos'
import { headersCacheEstendido } from '@/lib/ia/cache'
import { usageDeRespostaAnthropic } from '@/lib/ia/usage'
import { parsePontosIa } from './parse'
import type { InputRevisaoPeticao, PontoAtencaoRevisao, UsageTokens } from './tipos'

const SYSTEM = `Você é revisor de mérito de petições previdenciárias brasileiras.
Foque APENAS em:
1) Pedidos × fundamentação (pedido sem lastro no direito/fatos; fundamento sem pedido correspondente).
2) Contradições internas (fatos vs pedidos, datas, NB, benefício).
3) Tese inadequada ou arriscada para o tipo de benefício/agente (sem inventar lei).

NÃO foque em português superficial nem formatação (outro revisor faz isso).
Responda SOMENTE JSON:
{ "pontos": [ { "gravidade": "baixa|media|alta|critica", "trecho": "...", "problema": "...", "sugestao": "...", "categoria": "pedidos|contradicao|tese" } ] }
Se nada relevante: { "pontos": [] }. Sem markdown.`

export async function revisarComSonnet(opts: {
  anthropic: Anthropic
  input: InputRevisaoPeticao
}): Promise<{ pontos: PontoAtencaoRevisao[]; usage: UsageTokens; ms: number }> {
  const t0 = Date.now()
  const formJson = JSON.stringify(opts.input.formData || {}, null, 2).slice(0, 10_000)
  const texto = opts.input.texto.slice(0, 45_000)

  const user = `AGENTE: ${opts.input.agentType || 'peticao'}
CLIENTE: ${opts.input.clientName || '(não informado)'}

DADOS DO CASO (resumo):
${formJson}

TEXTO DA PETIÇÃO:
${texto}`

  const result = await opts.anthropic.messages.create(
    {
      model: MODELO_PETICAO,
      max_tokens: 3000,
      temperature: 0.15,
      system: SYSTEM,
      messages: [{ role: 'user', content: user }],
    },
    { headers: headersCacheEstendido() },
  )

  const text =
    result.content
      .filter((b) => b.type === 'text')
      .map((b) => ('text' in b ? b.text : ''))
      .join('')
      .trim() || ''

  return {
    pontos: parsePontosIa(text, 'sonnet'),
    usage: usageDeRespostaAnthropic(result.usage),
    ms: Date.now() - t0,
  }
}
