/**
 * Detecta intenção de Seguro-Defeso vs. seguro-desemprego CLT (ambíguo).
 * Heurística local — sem inventar conteúdo jurídico.
 */

import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'

export type IntencaoSeguro =
  | { tipo: 'seguro_defeso'; confianca: 'alta' | 'media' }
  | { tipo: 'ambiguo_seguro_desemprego' }
  | { tipo: 'nenhuma' }

function norm(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
}

/** Palavras que apontam ao fluxo Seguro-Defeso do pescador. */
const MARCADORES_DEFESO =
  /seguro[\s-]*defeso|defeso\b|pescador|pesca\s+artesanal|ribeirinho|seguro\s+do\s+pescador/

/** “Seguro desemprego” / “seguro-desemprego” sem marcador de defeso/pescador. */
const MARCADORES_SEGURO_DESEMPREGO =
  /seguro[\s-]*desemprego|seguro\s+desemprego/

export function detectarIntencaoSeguro(texto: string): IntencaoSeguro {
  const t = norm(texto)
  if (!t) return { tipo: 'nenhuma' }

  if (MARCADORES_DEFESO.test(t)) {
    return {
      tipo: 'seguro_defeso',
      confianca: /seguro[\s-]*defeso|seguro\s+do\s+pescador/.test(t)
        ? 'alta'
        : 'media',
    }
  }

  if (MARCADORES_SEGURO_DESEMPREGO.test(t)) {
    return { tipo: 'ambiguo_seguro_desemprego' }
  }

  return { tipo: 'nenhuma' }
}

export const AGENTE_SEGURO_DEFESO_KEY = AGENT_SEGURO_DEFESO

/** Campos essenciais do card compacto na conversa (espelham FormularioSeguroDefeso). */
export const CAMPOS_COLETA_SEGURO_DEFESO = [
  'nome',
  'cpf',
  'subsecao_judiciaria',
  'protocolo',
  'der',
  'houve_recurso',
  'data_indeferimento',
] as const

export type CampoColetaSeguroDefeso =
  (typeof CAMPOS_COLETA_SEGURO_DEFESO)[number]

export function labelCampoColetaSeguroDefeso(
  key: CampoColetaSeguroDefeso,
): string {
  const map: Record<CampoColetaSeguroDefeso, string> = {
    nome: 'Nome do cliente',
    cpf: 'CPF',
    subsecao_judiciaria: 'Subseção / UF',
    protocolo: 'Protocolo',
    der: 'DER',
    houve_recurso: 'Houve recurso?',
    data_indeferimento: 'Data do indeferimento',
  }
  return map[key]
}

/** Preenche faltantes com [PENDENTE] para o formulário completo. */
export function formSeguroDefesoComPendentes(
  dados: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = { ...dados }
  for (const k of CAMPOS_COLETA_SEGURO_DEFESO) {
    const v = String(out[k] || '').trim()
    if (!v) out[k] = '[PENDENTE]'
  }
  return out
}
