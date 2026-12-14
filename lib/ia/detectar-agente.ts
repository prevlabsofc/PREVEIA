/**
 * Detecta agente/categoria de petição a partir de texto livre do advogado.
 */

import { GRUPOS_AGENTES, type AgenteCatalogItem, type GrupoAgentesDef } from '@/lib/agentes/catalogo'

export type AgenteDetectado = {
  agentKey: string
  agentNome: string
  grupoId: number
  grupoLabel: string
  confianca: 'alta' | 'media' | 'baixa'
}

function norm(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
}

/** Heurística local (sem IA) para identificar o agente a partir do pedido. */
export function detectarAgenteDeTexto(texto: string): AgenteDetectado | null {
  const t = norm(texto)
  if (!t) return null

  const regras: Array<{
    test: RegExp
    key: string
    confianca: AgenteDetectado['confianca']
  }> = [
    {
      test: /salario[\s-]*maternidade.*(rural|segurad[oa]\s+especial|agricultor|ro[cç]a|pescador)/,
      key: 'salario-maternidade-rural',
      confianca: 'alta',
    },
    {
      test: /(rural|agricultor|ro[cç]a|pescador).*(salario[\s-]*maternidade|sm\b)/,
      key: 'salario-maternidade-rural',
      confianca: 'alta',
    },
    {
      test: /salario[\s-]*maternidade.*(mei|contribuinte\s+individual|autonom)/,
      key: 'salario-maternidade-ci',
      confianca: 'alta',
    },
    {
      test: /salario[\s-]*maternidade.*(facultativ|dona\s+de\s+casa)/,
      key: 'salario-maternidade-facultativa',
      confianca: 'alta',
    },
    {
      test: /salario[\s-]*maternidade.*(clt|carteira|empregad)/,
      key: 'salario-maternidade-clt',
      confianca: 'alta',
    },
    {
      test: /salario[\s-]*maternidade|sm\s+rural|beneficio\s+maternidade/,
      key: 'salario-maternidade-rural',
      confianca: 'media',
    },
    {
      test: /aposentadoria.*(idade\s+)?rural.*(mulher|55)/,
      key: 'apos-idade-rural-mulher',
      confianca: 'alta',
    },
    {
      test: /aposentadoria.*(idade\s+)?rural.*(homem|60)/,
      key: 'apos-idade-rural-homem',
      confianca: 'alta',
    },
    {
      test: /bpc.*idoso|loas.*idoso/,
      key: 'bpc-idoso',
      confianca: 'alta',
    },
    {
      test: /bpc|loas|beneficio\s+de\s+prestacao\s+continuada/,
      key: 'bpc-deficiencia',
      confianca: 'media',
    },
    {
      test: /auxilio[\s-]*doenca|auxilio[\s-]*incapacidade/,
      key: 'auxilio-incapacidade',
      confianca: 'media',
    },
    {
      test: /seguro[\s-]*defeso|seguro\s+do\s+pescador|(pescador|ribeirinho).*(defeso|seguro)|defeso.*(pescador|ribeirinho)/,
      key: 'seguro-defeso-pescador-ribeirinho',
      confianca: 'alta',
    },
    {
      test: /\bdefeso\b|\bpescador\b/,
      key: 'seguro-defeso-pescador-ribeirinho',
      confianca: 'media',
    },
  ]

  for (const r of regras) {
    if (!r.test.test(t)) continue
    const found = encontrarNoCatalogo(r.key)
    if (found) {
      return {
        agentKey: found.agente.key,
        agentNome: found.agente.nome,
        grupoId: found.grupo.id,
        grupoLabel: found.grupo.label,
        confianca: r.confianca,
      }
    }
  }

  return null
}

function encontrarNoCatalogo(
  key: string,
): { agente: AgenteCatalogItem; grupo: GrupoAgentesDef } | null {
  for (const g of GRUPOS_AGENTES) {
    const a = g.agentes.find((x) => x.key === key)
    if (a) return { agente: a, grupo: g }
  }
  // Fallback por substring no nome
  for (const g of GRUPOS_AGENTES) {
    const a = g.agentes.find((x) => x.key.includes(key) || key.includes(x.key))
    if (a) return { agente: a, grupo: g }
  }
  return null
}

export function encontrarAgentePorKey(key: string): AgenteDetectado | null {
  const found = encontrarNoCatalogo(key)
  if (!found) return null
  return {
    agentKey: found.agente.key,
    agentNome: found.agente.nome,
    grupoId: found.grupo.id,
    grupoLabel: found.grupo.label,
    confianca: 'alta',
  }
}
