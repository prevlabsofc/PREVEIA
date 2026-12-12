/**
 * Sonnet: juízo jurídico curto e denso
 * (conclusão, estratégia, riscos, benefício mais vantajoso).
 */

import Anthropic from '@anthropic-ai/sdk'
import { MODELO_PETICAO } from '@/lib/ia/modelos'
import {
  headersCacheEstendido,
  montarSystemComCache1h,
} from '@/lib/ia/cache'
import { usageDeRespostaAnthropic } from '@/lib/ia/usage'
import { INSTRUCOES_FIXAS_ANALISE } from './base-legal'
import type { EntradaAnalise, ResultadoCalculosAnalise, UsageAnalise } from './tipos'

export async function redigirJuizoAnalise(opts: {
  anthropic: Anthropic
  entrada: EntradaAnalise
  calculos: ResultadoCalculosAnalise
  baseLegalTexto: string
  descritivo?: string
}): Promise<{ texto: string; usage: UsageAnalise }> {
  const system = montarSystemComCache1h({
    cacheable: `${INSTRUCOES_FIXAS_ANALISE}\n\n${opts.baseLegalTexto}`,
    dynamic: `TAREFA: escreva APENAS o juízo jurídico (texto curto e denso).
NÃO refaça o histórico descritivo. NÃO recalcule números.

Seções obrigatórias:
1. CONCLUSÃO (direito ao benefício requerido: sim/não/parcial + por quê, com base nos números)
2. BENEFÍCIO MAIS VANTAJOSO (entre o requerido e alternativas plausíveis)
3. ESTRATÉGIA RECOMENDADA (administrativa/judicial, ordem de atos)
4. RISCOS E PONTOS DE ATENÇÃO
5. FUNDAMENTO LEGAL (só itens da base vigente)`,
  })

  const user = `DADOS DO CASO:
${JSON.stringify(opts.entrada, null, 2)}

${opts.calculos.numerosTexto}

${opts.descritivo ? `DESCRITIVO JÁ REDIGIDO (contexto; não repetir):\n${opts.descritivo.slice(0, 2500)}` : ''}`

  const result = await opts.anthropic.messages.create(
    {
      model: MODELO_PETICAO,
      max_tokens: 2800,
      temperature: 0.25,
      system,
      messages: [{ role: 'user', content: user }],
    },
    { headers: headersCacheEstendido() },
  )

  const texto =
    result.content
      .filter((b) => b.type === 'text')
      .map((b) => ('text' in b ? b.text : ''))
      .join('')
      .trim() || ''

  return { texto, usage: usageDeRespostaAnthropic(result.usage) }
}
