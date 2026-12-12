/**
 * Haiku: partes descritivas da análise
 * (resumo do histórico contributivo, vínculos, documentos faltantes).
 */

import Anthropic from '@anthropic-ai/sdk'
import { MODELO_AUX } from '@/lib/ia/modelos'
import {
  headersCacheEstendido,
  montarSystemComCache1h,
} from '@/lib/ia/cache'
import { usageDeRespostaAnthropic } from '@/lib/ia/usage'
import { INSTRUCOES_FIXAS_ANALISE } from './base-legal'
import type { EntradaAnalise, ResultadoCalculosAnalise, UsageAnalise } from './tipos'

export async function redigirDescritivoAnalise(opts: {
  anthropic: Anthropic
  entrada: EntradaAnalise
  calculos: ResultadoCalculosAnalise
  baseLegalTexto: string
}): Promise<{ texto: string; usage: UsageAnalise }> {
  const system = montarSystemComCache1h({
    cacheable: `${INSTRUCOES_FIXAS_ANALISE}\n\n${opts.baseLegalTexto}`,
    dynamic: `TAREFA: escreva APENAS as seções descritivas abaixo (sem conclusão estratégica nem juízo de mérito profundo).
Use os números do bloco de cálculos; não invente vínculos ou documentos.

Seções obrigatórias:
1. RESUMO DO HISTÓRICO CONTRIBUTIVO
2. VÍNCULOS / PERÍODOS CONSIDERADOS
3. DOCUMENTOS QUE FALTAM (checklist objetivo)`,
  })

  const user = `DADOS DO CASO:
${JSON.stringify(opts.entrada, null, 2)}

${opts.calculos.numerosTexto}`

  const result = await opts.anthropic.messages.create(
    {
      model: MODELO_AUX,
      max_tokens: 2200,
      temperature: 0.2,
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
