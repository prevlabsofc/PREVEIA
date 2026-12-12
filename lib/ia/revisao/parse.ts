/**
 * Parse / normalização de pontos de atenção vindos da IA.
 */

import {
  FONTES_REVISAO,
  GRAVIDADES_PONTO,
  type FonteRevisao,
  type GravidadePonto,
  type PontoAtencaoRevisao,
} from './tipos'

function limparJson(raw: string): string {
  return raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
}

function gravidadeDe(raw: unknown): GravidadePonto {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
  if (s === 'critica' || s === 'critical' || s === 'alta_critica') return 'critica'
  if (s === 'alta' || s === 'high' || s === 'grave') return 'alta'
  if (s === 'media' || s === 'média' || s === 'medium' || s === 'moderada') {
    return 'media'
  }
  if (s === 'baixa' || s === 'low' || s === 'leve') return 'baixa'
  if ((GRAVIDADES_PONTO as readonly string[]).includes(s)) {
    return s as GravidadePonto
  }
  return 'media'
}

function fonteDe(raw: unknown, fallback: FonteRevisao): FonteRevisao {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
  if ((FONTES_REVISAO as readonly string[]).includes(s)) {
    return s as FonteRevisao
  }
  return fallback
}

function idDe(prefix: string, i: number, trecho: string): string {
  const slug = trecho
    .slice(0, 24)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `${prefix}-${i}-${slug || 'ponto'}`
}

export function parsePontosIa(
  rawText: string,
  fonte: FonteRevisao,
): PontoAtencaoRevisao[] {
  if (!rawText.trim()) return []
  try {
    const limpo = limparJson(rawText)
    const parsed: unknown = JSON.parse(limpo)
    let lista: unknown[] = []
    if (Array.isArray(parsed)) {
      lista = parsed
    } else if (parsed && typeof parsed === 'object') {
      const o = parsed as Record<string, unknown>
      if (Array.isArray(o.pontos)) lista = o.pontos
      else if (Array.isArray(o.pontosAtencao)) lista = o.pontosAtencao
      else if (Array.isArray(o.items)) lista = o.items
    }
    return lista
      .map((item, i) => normalizarPonto(item, fonte, i))
      .filter((p): p is PontoAtencaoRevisao => p != null)
  } catch {
    return []
  }
}

function normalizarPonto(
  item: unknown,
  fonte: FonteRevisao,
  i: number,
): PontoAtencaoRevisao | null {
  if (!item || typeof item !== 'object') return null
  const o = item as Record<string, unknown>
  const trecho = String(o.trecho || o.excerpt || o.local || '').trim()
  const problema = String(
    o.problema || o.mensagem || o.descricao || o.issue || '',
  ).trim()
  const sugestao = String(o.sugestao || o.suggestion || o.correcao || '').trim()
  if (!problema && !sugestao) return null
  return {
    id: String(o.id || '').trim() || idDe(fonte, i, trecho || problema),
    gravidade: gravidadeDe(o.gravidade || o.severidade || o.severity),
    trecho: trecho || '(documento inteiro)',
    problema: problema || 'Ponto de atenção sem descrição.',
    sugestao: sugestao || 'Revisar manualmente este trecho.',
    fonte: fonteDe(o.fonte, fonte),
    categoria: o.categoria != null ? String(o.categoria) : undefined,
  }
}

/** Remove duplicatas aproximadas (mesmo problema + trecho). */
export function deduplicarPontos(
  pontos: PontoAtencaoRevisao[],
): PontoAtencaoRevisao[] {
  const seen = new Set<string>()
  const out: PontoAtencaoRevisao[] = []
  for (const p of pontos) {
    const key = `${normKey(p.problema)}|${normKey(p.trecho)}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(p)
  }
  return out
}

function normKey(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
}

export function ordenarPorGravidade(
  pontos: PontoAtencaoRevisao[],
): PontoAtencaoRevisao[] {
  const ordem: Record<GravidadePonto, number> = {
    critica: 0,
    alta: 1,
    media: 2,
    baixa: 3,
  }
  return [...pontos].sort(
    (a, b) => (ordem[a.gravidade] ?? 9) - (ordem[b.gravidade] ?? 9),
  )
}
