import 'server-only'

/**
 * Converte ações registradas em tools Anthropic.
 */

import type Anthropic from '@anthropic-ai/sdk'
import { listarAcoes, schemaParaAnthropic } from '@/lib/chat-acoes/registro'
import '@/lib/chat-acoes/index'

export function toolsChatAcoesAnthropic(): Anthropic.Tool[] {
  return listarAcoes().map((acao) => ({
    name: acao.nome,
    description: acao.descricao,
    input_schema: (acao.inputSchemaAnthropic ||
      schemaParaAnthropic(acao.schema)) as Anthropic.Tool['input_schema'],
  }))
}

/** Junta tools legadas da IA Geral com ações registradas (ações têm prioridade de nome). */
export function mesclarToolsIa(
  legado: Anthropic.Tool[],
  acoes: Anthropic.Tool[] = toolsChatAcoesAnthropic(),
): Anthropic.Tool[] {
  const nomesAcoes = new Set(acoes.map((t) => t.name))
  return [...acoes, ...legado.filter((t) => !nomesAcoes.has(t.name))]
}
