/**
 * Formatação segura para painéis admin (evita NaN / undefined na UI).
 */

export function numSafe(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : fallback
}

/** "—" quando ausente / inválido; senão número formatado. */
export function fmtNum(v: unknown, opts?: { digits?: number; empty?: string }): string {
  const empty = opts?.empty ?? '—'
  if (v == null || v === '' || v === 'undefined' || v === 'null') return empty
  const n = numSafe(v, Number.NaN)
  if (!Number.isFinite(n)) return empty
  const digits = opts?.digits
  if (digits == null) return String(Math.round(n))
  return n.toFixed(digits)
}

export function fmtBrl(v: unknown, empty = '—'): string {
  const n = numSafe(v, Number.NaN)
  if (!Number.isFinite(n)) return empty
  return `R$ ${n.toFixed(2)}`
}

export function fmtPct(v: unknown, empty = '—'): string {
  const n = numSafe(v, Number.NaN)
  if (!Number.isFinite(n)) return empty
  const arred = Math.round(n * 10) / 10
  return Number.isInteger(arred) ? `${arred}%` : `${arred.toFixed(1).replace('.', ',')}%`
}

export function fmtTokensK(v: unknown, empty = '—'): string {
  const n = numSafe(v, Number.NaN)
  if (!Number.isFinite(n)) return empty
  return `${(n / 1000).toFixed(1)}k`
}

export function labelOuTraco(v: unknown, empty = '—'): string {
  if (v == null) return empty
  const s = String(v).trim()
  if (!s || s === 'undefined' || s === 'null') return empty
  return s
}
