/**
 * Normalização e matching de texto para buscas do app
 * (gerar-peca, modelos, clientes, busca global).
 */

/** Minúsculas, sem acentos, pontuação → espaço, espaços colapsados. */
export function normalizarTextoBusca(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[-—–−_/\\|.,;:!?()[\]{}'"`~@#$%^&*+=<>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Palavras normalizadas da busca (ordem preservada, sem vazios). */
export function palavrasBusca(s: string): string[] {
  const n = normalizarTextoBusca(s)
  if (!n) return []
  return n.split(' ').filter(Boolean)
}

/** Junta campos em um haystack normalizado. */
export function haystackBusca(
  campos: Array<string | null | undefined>,
): string {
  return normalizarTextoBusca(campos.filter(Boolean).join(' '))
}

/** Exige que TODAS as palavras da busca apareçam no haystack (qualquer ordem). */
export function contemTodasPalavras(
  haystackOuCampos: string | Array<string | null | undefined>,
  query: string,
): boolean {
  const palavras = palavrasBusca(query)
  if (palavras.length === 0) return true
  const hay =
    typeof haystackOuCampos === 'string'
      ? normalizarTextoBusca(haystackOuCampos)
      : haystackBusca(haystackOuCampos)
  if (!hay) return false
  const tokens = new Set(hay.split(' ').filter(Boolean))
  return palavras.every(
    (p) => tokens.has(p) || hay.includes(p),
  )
}

export type RankBusca = {
  /** 0 = título começa com o termo; 1 = título contém; 2 = demais campos */
  faixa: 0 | 1 | 2
  /** Menor = melhor dentro da faixa */
  posicao: number
}

/**
 * Ranking: título começa com o termo > título contém > subtítulo/categoria.
 * Sem match → null.
 */
export function rankBuscaTexto(
  query: string,
  titulo: string,
  camposSecundarios: Array<string | null | undefined> = [],
): RankBusca | null {
  const q = normalizarTextoBusca(query)
  if (!q) return { faixa: 0, posicao: 0 }
  if (!contemTodasPalavras([titulo, ...camposSecundarios], query)) return null

  const tituloN = normalizarTextoBusca(titulo)
  if (tituloN.startsWith(q) || tituloN.split(' ').join(' ').startsWith(q)) {
    return { faixa: 0, posicao: 0 }
  }
  // Também: primeira palavra do título + resto se a query for multi-palavra
  const palavras = palavrasBusca(query)
  if (palavras.length > 0 && tituloN.startsWith(palavras[0])) {
    // Se todas as palavras estão no título e o título começa com a 1ª
    if (contemTodasPalavras(titulo, query)) {
      return { faixa: 0, posicao: 0 }
    }
  }

  if (contemTodasPalavras(titulo, query)) {
    const pos = Math.min(
      ...palavras.map((p) => {
        const i = tituloN.indexOf(p)
        return i < 0 ? 9999 : i
      }),
    )
    return { faixa: 1, posicao: pos }
  }

  const secN = haystackBusca(camposSecundarios)
  const pos = Math.min(
    ...palavras.map((p) => {
      const i = secN.indexOf(p)
      return i < 0 ? 9999 : i
    }),
  )
  return { faixa: 2, posicao: pos }
}

export function compararRankBusca(a: RankBusca, b: RankBusca): number {
  if (a.faixa !== b.faixa) return a.faixa - b.faixa
  return a.posicao - b.posicao
}

const PONTUACAO_BUSCA = /[-—–−_/\\|.,;:!?()[\]{}'"`~@#$%^&*+=<>]/

/**
 * Partes do texto original com flag de match (para highlight discreto).
 * Matching é por palavras normalizadas; o slice usa o texto original.
 */
export function partesDestaqueBusca(
  texto: string,
  query: string,
): Array<{ texto: string; match: boolean }> {
  const raw = String(texto || '')
  const palavras = palavrasBusca(query)
  if (!raw || palavras.length === 0) return [{ texto: raw, match: false }]

  type Cell = { norm: string; origIndex: number }
  const cells: Cell[] = []
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]
    if (PONTUACAO_BUSCA.test(ch) || /\s/.test(ch)) {
      cells.push({ norm: ' ', origIndex: i })
      continue
    }
    const base = ch.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    for (const c of base) {
      if (/[a-z0-9]/.test(c)) cells.push({ norm: c, origIndex: i })
    }
  }

  const collapsed: Cell[] = []
  for (const c of cells) {
    if (c.norm === ' ' && collapsed.at(-1)?.norm === ' ') continue
    collapsed.push(c)
  }
  while (collapsed[0]?.norm === ' ') collapsed.shift()
  while (collapsed.at(-1)?.norm === ' ') collapsed.pop()

  const normStr = collapsed.map((c) => c.norm).join('')
  type Span = { start: number; end: number }
  const spans: Span[] = []

  for (const p of palavras) {
    let from = 0
    while (from < normStr.length) {
      const i = normStr.indexOf(p, from)
      if (i < 0) break
      const startCell = collapsed[i]
      const endCell = collapsed[i + p.length - 1]
      if (startCell && endCell) {
        spans.push({ start: startCell.origIndex, end: endCell.origIndex + 1 })
      }
      from = i + Math.max(1, p.length)
    }
  }

  if (spans.length === 0) return [{ texto: raw, match: false }]

  spans.sort((a, b) => a.start - b.start || a.end - b.end)
  const merged: Span[] = []
  for (const s of spans) {
    const last = merged[merged.length - 1]
    if (last && s.start <= last.end) {
      last.end = Math.max(last.end, s.end)
    } else {
      merged.push({ ...s })
    }
  }

  const parts: Array<{ texto: string; match: boolean }> = []
  let cursor = 0
  for (const s of merged) {
    if (s.start > cursor) {
      parts.push({ texto: raw.slice(cursor, s.start), match: false })
    }
    parts.push({ texto: raw.slice(s.start, s.end), match: true })
    cursor = s.end
  }
  if (cursor < raw.length) {
    parts.push({ texto: raw.slice(cursor), match: false })
  }
  return parts.filter((p) => p.texto.length > 0)
}

/* ── Sinônimos de modelos (lista fixa; não inventa conteúdo jurídico) ── */

export type SinonimoModelo = {
  /** Frases normalizadas (já sem acento) que disparam o sinônimo */
  frases: string[]
  /** keys do catálogo GRUPOS_AGENTES */
  keys: string[]
}

export const SINONIMOS_MODELOS: SinonimoModelo[] = [
  {
    frases: [
      'seguro desemprego pescador',
      'seguro de defeso',
      'defeso',
      'pescador artesanal',
    ],
    keys: [
      'seguro-defeso-pescador-ribeirinho',
      'apos-rural-pescador',
    ],
  },
  {
    frases: ['salario maternidade', 'licenca maternidade'],
    keys: [
      'salario-maternidade-rural',
      'salario-maternidade-ci',
      'salario-maternidade-facultativa',
      'salario-maternidade-clt',
    ],
  },
  {
    frases: ['bpc', 'loas'],
    keys: ['bpc-deficiencia', 'bpc-idoso'],
  },
  {
    frases: ['auxilio doenca', 'incapacidade'],
    keys: ['auxilio-incapacidade'],
  },
]

export const ATALHOS_BUSCA_MODELOS = [
  { label: 'Salário-Maternidade', query: 'salario maternidade' },
  { label: 'Aposent. Rural', query: 'aposentadoria rural' },
  { label: 'BPC/LOAS', query: 'bpc' },
  { label: 'Auxílio-doença', query: 'auxilio doenca' },
] as const

/** Keys de modelos acionadas por sinônimo da query (frase inteira presente). */
export function keysPorSinonimoBusca(query: string): string[] {
  const qPalavras = palavrasBusca(query)
  if (qPalavras.length === 0) return []
  const qSet = new Set(qPalavras)
  const keys = new Set<string>()

  for (const sin of SINONIMOS_MODELOS) {
    for (const frase of sin.frases) {
      const fp = palavrasBusca(frase)
      if (fp.length === 0) continue
      const ok = fp.every((p) => qSet.has(p))
      if (ok) {
        for (const k of sin.keys) keys.add(k)
        break
      }
    }
  }
  return [...keys]
}
