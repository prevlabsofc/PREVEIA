import { idadeCompleta, parseDataLocal } from './datas'
import type { ResultadoIdade } from './tipos'

/** Idade do segurado na DER. */
export function idadeNaDer(
  dataNascimento: Date | string,
  der: Date | string,
): ResultadoIdade | null {
  const nasc = parseDataLocal(dataNascimento)
  const derDt = parseDataLocal(der)
  if (!nasc || !derDt) return null
  return idadeCompleta(nasc, derDt)
}

/** DIB = DER quando não houver outra regra cadastrada (cálculo puro de data). */
export function dibAPartirDaDer(der: Date | string): string | null {
  const d = parseDataLocal(der)
  if (!d) return null
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
