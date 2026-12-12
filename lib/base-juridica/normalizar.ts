/**
 * Normalização de identificadores jurídicos para comparação com a base.
 * Não inventa conteúdo — só canônica a forma textual.
 */

const ACENTOS: Record<string, string> = {
  á: 'a',
  à: 'a',
  â: 'a',
  ã: 'a',
  ä: 'a',
  é: 'e',
  è: 'e',
  ê: 'e',
  ë: 'e',
  í: 'i',
  ì: 'i',
  î: 'i',
  ï: 'i',
  ó: 'o',
  ò: 'o',
  ô: 'o',
  õ: 'o',
  ö: 'o',
  ú: 'u',
  ù: 'u',
  û: 'u',
  ü: 'u',
  ç: 'c',
  ñ: 'n',
}

export function removerAcentos(s: string): string {
  return s.replace(/[áàâãäéèêëíìîïóòôõöúùûüçñ]/gi, (ch) => {
    const lower = ch.toLowerCase()
    const base = ACENTOS[lower] ?? lower
    return ch === lower ? base : base.toUpperCase()
  })
}

/** Colapsa espaços, remove pontuação decorativa e lower-case. */
export function normalizarIdentificador(texto: string): string {
  let t = removerAcentos(String(texto || '').trim().toLowerCase())
  t = t.replace(/n[º°o]\.?/gi, ' ')
  t = t.replace(/[,.;:()\[\]"'`]/g, ' ')
  t = t.replace(/\s+/g, ' ').trim()
  // Ano 2 dígitos → mantém como está (comparação flexível em match).
  return t
}

/** Expande ano /91 → /1991 quando óbvio (>= 50 = 19xx, senão 20xx). */
export function expandirAnoCurto(norm: string): string {
  return norm.replace(/\/(\d{2})(?!\d)/g, (_m, yy: string) => {
    const n = Number(yy)
    const full = n >= 50 ? 1900 + n : 2000 + n
    return `/${full}`
  })
}

/** Chave de comparação estável para upsert/lookup. */
export function chaveIdentificador(texto: string): string {
  return expandirAnoCurto(normalizarIdentificador(texto))
}
