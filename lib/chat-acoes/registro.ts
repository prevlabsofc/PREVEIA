import 'server-only'

/**
 * Registro tipado de ações do chat. O index junta os grupos;
 * este módulo só guarda o mapa e helpers de lookup.
 */

import { z } from 'zod'
import type { ChatAcaoDefinicao } from '@/lib/chat-acoes/tipos'

const registro = new Map<string, ChatAcaoDefinicao>()

export function registrarAcoes(acoes: readonly ChatAcaoDefinicao[]): void {
  for (const acao of acoes) {
    if (registro.has(acao.nome)) {
      throw new Error(`[chat-acoes] Ação duplicada: ${acao.nome}`)
    }
    registro.set(acao.nome, acao)
  }
}

export function obterAcao(nome: string): ChatAcaoDefinicao | undefined {
  return registro.get(nome)
}

export function listarAcoes(): ChatAcaoDefinicao[] {
  return Array.from(registro.values())
}

export function ehAcaoRegistrada(nome: string): boolean {
  return registro.has(nome)
}

/** Converte schema Zod → JSON Schema Anthropic (sem $schema). */
export function schemaParaAnthropic(schema: z.ZodType): Record<string, unknown> {
  const raw = z.toJSONSchema(schema) as Record<string, unknown>
  const { $schema: _s, ...rest } = raw
  if (rest.type !== 'object') {
    return {
      type: 'object',
      properties: {},
      additionalProperties: false,
    }
  }
  return rest
}
