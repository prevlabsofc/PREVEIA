import { diasEntre, mesesCompletosPorDias, parseDataLocal } from './datas'
import type { ContagemPrazo } from './tipos'

/** Contagem de prazo em dias corridos a partir de um marco até a referência. */
export function contarPrazo(opts: {
  inicio: Date | string
  referencia?: Date | string | null
  /** Prazo em dias corridos; se omitido, só retorna decorridos. */
  prazoDias?: number | null
}): ContagemPrazo | null {
  const inicio = parseDataLocal(opts.inicio)
  if (!inicio) return null
  const ref = parseDataLocal(opts.referencia ?? new Date()) ?? new Date()
  const diasCorridos = diasEntre(inicio, ref, { inclusivo: false })
  const prazo = opts.prazoDias
  const vencido =
    typeof prazo === 'number' && Number.isFinite(prazo)
      ? diasCorridos >= prazo
      : false
  return {
    diasCorridos,
    mesesCompletos: mesesCompletosPorDias(diasCorridos),
    vencido,
  }
}
