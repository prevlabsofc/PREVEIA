/**
 * Helpers de formatação de texto para exibição (não persistem no banco).
 */

const PARTICULAS_NOME = new Set(['da', 'de', 'do', 'das', 'dos', 'e'])

/**
 * Title case PT-BR para nomes de pessoas.
 * Partículas (da, de, do, das, dos, e) ficam em minúsculo, exceto no início.
 * Null/undefined/vazio → "". E-mails são preservados sem alteração.
 */
export function formatarNome(nome: string | null | undefined): string {
  if (nome == null) return ''
  const raw = String(nome).trim()
  if (!raw) return ''
  // Não formatar e-mail usado como fallback de nome.
  if (raw.includes('@')) return raw

  return raw
    .toLocaleLowerCase('pt-BR')
    .split(/\s+/)
    .map((parte, i) => {
      if (!parte) return parte
      if (i > 0 && PARTICULAS_NOME.has(parte)) return parte
      const primeira = parte.charAt(0).toLocaleUpperCase('pt-BR')
      return primeira + parte.slice(1)
    })
    .join(' ')
}
