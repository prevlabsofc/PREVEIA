/**
 * Helpers de formatação de texto para exibição (não persistem no banco).
 */

const PARTICULAS_NOME = new Set(['da', 'de', 'do', 'das', 'dos', 'e'])

/**
 * Título de documento para exibição: troca slug (`peticao_salario...`) por
 * palavras legíveis. Não altera o valor gravado.
 */
export function formatarTituloDocumento(titulo: string | null | undefined): string {
  if (titulo == null) return ''
  const raw = String(titulo).trim()
  if (!raw) return ''
  const spaced = raw
    .replace(/\.[a-z0-9]{1,5}$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return formatarNome(spaced)
}

/**
 * Title case PT-BR para nomes de pessoas.
 * Partículas (da, de, do, das, dos, e) ficam em minúsculo, exceto no início.
 * Texto entre parênteses NÃO é capitalizado (ex.: "(cliente fictícia)").
 * Null/undefined/vazio → "". E-mails são preservados sem alteração.
 */
export function formatarNome(nome: string | null | undefined): string {
  if (nome == null) return ''
  const raw = String(nome).trim()
  if (!raw) return ''
  // Não formatar e-mail usado como fallback de nome.
  if (raw.includes('@')) return raw

  // Preserva trechos entre parênteses em minúsculo (rótulos como "cliente fictícia").
  const partesParen: string[] = []
  const comPlaceholders = raw.replace(/\([^)]*\)/g, (m) => {
    const idx = partesParen.length
    partesParen.push(m.toLocaleLowerCase('pt-BR'))
    return `\u0000${idx}\u0000`
  })

  const formatado = comPlaceholders
    .toLocaleLowerCase('pt-BR')
    .split(/\s+/)
    .map((parte, i) => {
      if (!parte) return parte
      if (i > 0 && PARTICULAS_NOME.has(parte)) return parte
      // Placeholder de parênteses
      if (/^\u0000\d+\u0000$/.test(parte)) return parte
      const primeira = parte.charAt(0).toLocaleUpperCase('pt-BR')
      return primeira + parte.slice(1)
    })
    .join(' ')

  return formatado.replace(/\u0000(\d+)\u0000/g, (_, i: string) => partesParen[Number(i)] || '')
}
