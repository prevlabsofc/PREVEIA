/**
 * Tipos/constantes e helpers de conferência seguros para o browser.
 * (Sem fs/path/pizzip — pode ir no bundle de cliente.)
 */

export const CLASSIFICACAO_APTA = 'APTA À REVISÃO FINAL' as const
export const CLASSIFICACAO_PENDENTE = 'PENDENTE DE COMPLEMENTAÇÃO' as const

export type ClassificacaoConferencia =
  | typeof CLASSIFICACAO_APTA
  | typeof CLASSIFICACAO_PENDENTE

export type RelatorioConferenciaSeguroDefeso = {
  ponto01_conferencia_cadastral: string
  ponto02_conferencia_documental: string
  ponto03_entrevista_administrativa: string
  ponto04_estrategia_juridica: string
  ponto05_alteracoes_na_matriz: string
  ponto06_conclusao: string
  classificacao: ClassificacaoConferencia
  /** Divergências folha ↔ petição (bloqueiam confirmação). */
  divergencias_folha_peticao?: string[]
  /** Campos com [PENDENTE] na folha/petição. */
  pendencias?: string[]
}

const KEYS_PONTOS = [
  'ponto01_conferencia_cadastral',
  'ponto02_conferencia_documental',
  'ponto03_entrevista_administrativa',
  'ponto04_estrategia_juridica',
  'ponto05_alteracoes_na_matriz',
  'ponto06_conclusao',
] as const

function asStr(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

function normalizarClassificacao(raw: string): ClassificacaoConferencia | null {
  const u = raw
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
  if (u.includes('APTA') && u.includes('REVISAO')) return CLASSIFICACAO_APTA
  if (u.includes('PENDENTE')) return CLASSIFICACAO_PENDENTE
  if (raw === CLASSIFICACAO_APTA) return CLASSIFICACAO_APTA
  if (raw === CLASSIFICACAO_PENDENTE) return CLASSIFICACAO_PENDENTE
  return null
}

/** Valida JSON do relatório; retorna null se inválido. */
export function validarRelatorioConferencia(
  raw: unknown,
): RelatorioConferenciaSeguroDefeso | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const out: Partial<RelatorioConferenciaSeguroDefeso> = {}
  for (const k of KEYS_PONTOS) {
    const s = asStr(o[k])
    if (!s) return null
    out[k] = s
  }
  const clas = normalizarClassificacao(asStr(o.classificacao))
  if (!clas) return null
  out.classificacao = clas

  const div = o.divergencias_folha_peticao
  if (Array.isArray(div)) {
    out.divergencias_folha_peticao = div
      .filter((x): x is string => typeof x === 'string')
      .map((s) => s.trim())
      .filter(Boolean)
  }
  const pend = o.pendencias
  if (Array.isArray(pend)) {
    out.pendencias = pend
      .filter((x): x is string => typeof x === 'string')
      .map((s) => s.trim())
      .filter(Boolean)
  }
  return out as RelatorioConferenciaSeguroDefeso
}

/** Extrai JSON de resposta da IA (bloco puro ou fenced). */
export function extrairJsonRelatorio(
  texto: string,
): RelatorioConferenciaSeguroDefeso | null {
  const raw = String(texto || '').trim()
  if (!raw) return null
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1]!.trim() : raw
  try {
    return validarRelatorioConferencia(JSON.parse(candidate))
  } catch {
    const start = candidate.indexOf('{')
    const end = candidate.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return validarRelatorioConferencia(
          JSON.parse(candidate.slice(start, end + 1)),
        )
      } catch {
        return null
      }
    }
    return null
  }
}

export function relatorioPermiteConfirmacao(
  rel: RelatorioConferenciaSeguroDefeso | null,
  pendenciasFolha: string[],
): boolean {
  if (!rel) return false
  if (rel.classificacao !== CLASSIFICACAO_APTA) return false
  if (pendenciasFolha.length > 0) return false
  if ((rel.divergencias_folha_peticao || []).length > 0) return false
  if ((rel.pendencias || []).length > 0) return false
  return true
}

export const SCHEMA_RELATORIO_CONFERENCIA_HINT = `{
  "ponto01_conferencia_cadastral": "string",
  "ponto02_conferencia_documental": "string",
  "ponto03_entrevista_administrativa": "string",
  "ponto04_estrategia_juridica": "string",
  "ponto05_alteracoes_na_matriz": "string",
  "ponto06_conclusao": "string",
  "classificacao": "APTA À REVISÃO FINAL" | "PENDENTE DE COMPLEMENTAÇÃO",
  "divergencias_folha_peticao": ["..."],
  "pendencias": ["..."]
}`
