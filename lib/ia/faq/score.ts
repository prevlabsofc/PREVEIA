/**
 * Ranking textual no app (complementa / fallback da RPC pg_trgm).
 * Sem embeddings — tokens + cobertura de bigramas de caracteres.
 */

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokens(texto: string): Set<string> {
  const t = normalizar(texto)
  if (!t) return new Set()
  return new Set(t.split(' ').filter((w) => w.length > 1))
}

function bigramas(texto: string): Set<string> {
  const t = normalizar(texto).replace(/\s/g, '')
  const out = new Set<string>()
  if (t.length < 2) {
    if (t) out.add(t)
    return out
  }
  for (let i = 0; i < t.length - 1; i++) {
    out.add(t.slice(i, i + 2))
  }
  return out
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size && !b.size) return 1
  if (!a.size || !b.size) return 0
  let inter = 0
  for (const x of a) {
    if (b.has(x)) inter++
  }
  const uni = a.size + b.size - inter
  return uni === 0 ? 0 : inter / uni
}

function cobertura(query: Set<string>, cand: Set<string>): number {
  if (!query.size) return 0
  let hit = 0
  for (const x of query) {
    if (cand.has(x)) hit++
  }
  return hit / query.size
}

/**
 * Score 0–1 entre pergunta do usuário e (canônica + variações).
 * Combina Jaccard de tokens, cobertura da query e similaridade de bigramas.
 */
export function scoreTextual(
  pergunta: string,
  candidato: { pergunta_canonica: string; variacoes?: string[]; texto_busca?: string },
): number {
  const q = normalizar(pergunta)
  if (!q) return 0

  const textos: string[] = [candidato.pergunta_canonica]
  if (candidato.variacoes?.length) textos.push(...candidato.variacoes)
  if (candidato.texto_busca) textos.push(candidato.texto_busca)

  let melhor = 0
  const qTok = tokens(q)
  const qBi = bigramas(q)

  for (const raw of textos) {
    const c = normalizar(raw)
    if (!c) continue
    if (c === q) return 1

    const cTok = tokens(c)
    const cBi = bigramas(c)
    const jac = jaccard(qTok, cTok)
    const cov = cobertura(qTok, cTok)
    const bi = jaccard(qBi, cBi)
    // Peso alto em cobertura: a pergunta do user deve caber no candidato.
    const score = 0.35 * jac + 0.4 * cov + 0.25 * bi
    if (score > melhor) melhor = score
  }

  return Math.min(1, Math.max(0, melhor))
}
