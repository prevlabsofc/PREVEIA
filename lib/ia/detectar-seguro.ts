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

/** Verbos / pedidos de montar peça. */
const MARCADORES_GERAR_PETICAO =
  /\b(gerar|fazer|redigir|montar|escrever|elaborar|preparar|iniciar|abrir)\b.*\b(peti|peca|formulario|fluxo)\b|\b(peti|peca)\b.*\b(gerar|fazer|redigir|montar|escrever|elaborar|preparar)\b|\b(gerar|preparar|montar)\s+(o\s+|a\s+|um\s+|uma\s+)?(seguro|defeso|peti|peca)/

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

/**
 * Perguntas explicativas (o que é, como funciona, requisitos, prazo…)
 * → resposta normal da IA, sem card de coleta.
 */
export function ehPerguntaExplicativaSeguro(texto: string): boolean {
  const t = norm(texto).trim()
  if (!t) return false
  if (MARCADORES_GERAR_PETICAO.test(t)) return false

  if (
    /^(o\s+que|que\s+e|como\s+funciona|me\s+explica|explique|resuma|descreva|quais?\s+(sao\s+)?(os\s+)?requisitos|qual\s+(e\s+)?(o\s+)?(prazo|efeito|cabimento)|documentos|carencia|prazo|decadencia|prescricao)\b/.test(
      t,
    )
  ) {
    return true
  }

  if (
    /\b(o\s+que\s+(e|significa)|como\s+funciona|me\s+explica|explique|quais?\s+requisitos|requisitos\s+do|prazo\s+(do|de|para)|documentos\s+(do|para|necess)|decadencia|prescricao)\b/.test(
      t,
    )
  ) {
    return true
  }

  // "qual a X do seguro-defeso" / "diferença entre" — dúvida, não gerar peça
  if (
    /^(qual|quais)\s+/.test(t) ||
    /\bdiferenca\s+entre\b/.test(t) ||
    /\b(me\s+)?fala\s+sobre\b/.test(t)
  ) {
    return true
  }

  if (/\?$/.test(t) && !MARCADORES_GERAR_PETICAO.test(t)) {
    // "seguro-defeso?" solto ainda pode ser atalho; só trata como pergunta se houver verbo explicativo
    return /\b(o\s+que|como|por\s*que|porque|quando|onde|qual|quais|explique|requisito|prazo|documento|decadencia|prescricao)\b/.test(
      t,
    )
  }

  return false
}

/**
 * Pedido de petição cortado / sem tipo (“Gere uma petição de”).
 * Resposta esperada: uma linha pedindo o complemento.
 */
export function pedidoPeticaoIncompleto(texto: string): boolean {
  const t = norm(texto).trim()
  if (!t) return false
  if (t.length > 80) return false
  if (MARCADORES_DEFESO.test(t)) return false
  if (
    /^(gere|gerar|faca|fazer|elabore|elaborar|monte|montar|prepare|preparar)\s+(uma\s+|a\s+|o\s+)?(peti(cao)?|peca)(\s+de)?\s*\.?$/i.test(
      t,
    )
  ) {
    return true
  }
  if (
    /^(gere|gerar)\s+(uma\s+)?peti(cao)?\s+de\s*$/i.test(t) ||
    /^(gere|gerar)\s+(uma\s+)?peti(cao)?\s*$/i.test(t)
  ) {
    return true
  }
  return false
}

/**
 * Card interativo só quando a intenção é GERAR/PREPARAR petição
 * (ou “seguro desemprego” / “seguro-defeso” soltos).
 * Geração completa com dados colados segue para tool-calling (não abre card).
 */
export function deveAbrirCardSeguro(texto: string): boolean {
  const intencao = detectarIntencaoSeguro(texto)
  if (intencao.tipo === 'nenhuma') return false
  if (ehPerguntaExplicativaSeguro(texto)) return false

  // “seguro desemprego” solto → desambiguação no cliente
  if (intencao.tipo === 'ambiguo_seguro_desemprego') return true

  // Seguro-Defeso: geração via tool-calling (gerar_peticao_seguro_defeso), sem card de coleta.
  return false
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
    // Select sim/não: vazio permanece '' (value inválido no <select>).
    // Na peça/folha: parseHouveRecursoForm → null → [PENDENTE: houve recurso?].
    if (k === 'houve_recurso') {
      const hr = String(out[k] || '').trim().toLowerCase()
      if (hr === 'sim' || hr === 'nao' || hr === 'não') {
        out[k] = hr === 'não' ? 'nao' : hr
      } else {
        out[k] = ''
      }
      continue
    }
    const v = String(out[k] || '').trim()
    if (!v) out[k] = '[PENDENTE]'
  }
  return out
}
