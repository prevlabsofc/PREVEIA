/**
 * Normaliza datas BR (DD/MM/YYYY) ou ISO (YYYY-MM-DD) para o valor
 * esperado por `<input type="date">` (YYYY-MM-DD).
 */
export function toDateInputValue(raw: string | null | undefined): string {
  const s = String(raw || '').trim()
  if (!s) return ''
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  const br = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/)
  if (br) {
    const d = br[1].padStart(2, '0')
    const m = br[2].padStart(2, '0')
    return `${br[3]}-${m}-${d}`
  }
  return s.slice(0, 10)
}
