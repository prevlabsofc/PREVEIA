/**
 * Escapa valores para filtros PostgREST (.or / .filter).
 * Nunca concatenar texto do usuário sem escapar.
 */

/** Escapa vírgulas, pontos e caracteres especiais do filter PostgREST. */
export function escapePostgrestFilterValue(raw: string): string {
  const s = String(raw ?? '')
  // Aspas duplas escapam o valor; escape interno de " e \
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

/** Valor seguro para .eq embutido em .or() (UUID ou id conhecido). */
export function escapePostgrestOrEq(column: string, value: string): string {
  const col = String(column).replace(/[^a-zA-Z0-9_]/g, '')
  return `${col}.eq.${escapePostgrestFilterValue(value)}`
}

/** Valor seguro para .ilike embutido em .or(). */
export function escapePostgrestOrIlike(
  column: string,
  pattern: string,
): string {
  const col = String(column).replace(/[^a-zA-Z0-9_]/g, '')
  return `${col}.ilike.${escapePostgrestFilterValue(pattern)}`
}

/** Monta cláusula .or() a partir de partes já escapadas. */
export function montarOr(...parts: string[]): string {
  return parts.filter(Boolean).join(',')
}
