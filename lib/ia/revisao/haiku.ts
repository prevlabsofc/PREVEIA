/**
 * Revisão Haiku: dados × cadastro/anexos, português, formatação, citações × base.
 */

import Anthropic from '@anthropic-ai/sdk'
import { MODELO_AUX } from '@/lib/ia/modelos'
import { headersCacheEstendido } from '@/lib/ia/cache'
import { usageDeRespostaAnthropic } from '@/lib/ia/usage'
import { parsePontosIa } from './parse'
import type { InputRevisaoPeticao, PontoAtencaoRevisao, UsageTokens } from './tipos'

const SYSTEM = `Você é revisor formal de petições previdenciárias brasileiras.
Foque APENAS em:
1) Dados da peça × formulário/cadastro/anexos (inconsistências, campos faltando no texto).
2) Português (gramática, concordância, clareza) — só erros claros.
3) Formatação processual (endereçamento, seções, pedidos numerados).
4) Citações jurídicas × lista de bases permitidas (inventadas ou fora da lista = ponto).

NÃO julgue mérito da tese nem adequação estratégica (isso é do outro revisor).
Responda SOMENTE JSON:
{ "pontos": [ { "gravidade": "baixa|media|alta|critica", "trecho": "...", "problema": "...", "sugestao": "...", "categoria": "dados|portugues|formatacao|citacao" } ] }
Se nada relevante: { "pontos": [] }. Sem markdown.`

export async function revisarComHaiku(opts: {
  anthropic: Anthropic
  input: InputRevisaoPeticao
}): Promise<{ pontos: PontoAtencaoRevisao[]; usage: UsageTokens; ms: number }> {
  const t0 = Date.now()
  const formJson = JSON.stringify(opts.input.formData || {}, null, 2).slice(0, 12_000)
  const texto = opts.input.texto.slice(0, 40_000)
  const bases =
    opts.input.basesPermitidas?.trim() ||
    '(nenhuma base vigente cadastrada — marque citações duvidosas)'
  const anexos = (opts.input.resumosAnexos || '').trim().slice(0, 8_000)

  const user = `AGENTE: ${opts.input.agentType || 'peticao'}
CLIENTE: ${opts.input.clientName || '(não informado)'}

FORMULÁRIO / CADASTRO:
${formJson}

RESUMOS DE ANEXOS:
${anexos || '(nenhum)'}

BASES JURÍDICAS PERMITIDAS (vigentes):
${bases}

TEXTO DA PETIÇÃO:
${texto}`

  const result = await opts.anthropic.messages.create(
    {
      model: MODELO_AUX,
      max_tokens: 2500,
      temperature: 0.1,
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
    pontos: parsePontosIa(text, 'haiku'),
    usage: usageDeRespostaAnthropic(result.usage),
    ms: Date.now() - t0,
  }
}
