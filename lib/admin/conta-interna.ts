/**
 * Contas internas (Prev Labs / Marple) — não devem gerar alerta de cota.
 * Heurística + flag opcional `is_conta_interna` (migration 20270348).
 */

const DOMINIOS_INTERNOS = ['prevlabs.com.br', 'marple.com.br', 'marple.local']

export function ehEmailInterno(email: string | null | undefined): boolean {
  const e = String(email || '')
    .trim()
    .toLowerCase()
  if (!e.includes('@')) return false
  const dominio = e.split('@').pop() || ''
  return DOMINIOS_INTERNOS.some((d) => dominio === d || dominio.endsWith(`.${d}`))
}

export function ehNomeContaInterna(nome: string | null | undefined): boolean {
  const n = String(nome || '')
    .trim()
    .toLowerCase()
  if (!n) return false
  return (
    /prev\s*labs/.test(n) ||
    n === 'prevlabs' ||
    n === 'marple' ||
    /marple\s*(labs|interno)/.test(n)
  )
}

export type ContaInternaHints = {
  is_conta_interna?: boolean | null
  is_super_admin?: boolean | null
  email?: string | null
  name?: string | null
  office_name?: string | null
  office_is_conta_interna?: boolean | null
}

/** True se a conta deve ser tratada como interna (alertas de cota). */
export function ehContaInterna(hints: ContaInternaHints): boolean {
  if (hints.is_conta_interna === true) return true
  if (hints.office_is_conta_interna === true) return true
  if (hints.is_super_admin === true) return true
  if (ehEmailInterno(hints.email)) return true
  if (ehNomeContaInterna(hints.name)) return true
  if (ehNomeContaInterna(hints.office_name)) return true
  return false
}
