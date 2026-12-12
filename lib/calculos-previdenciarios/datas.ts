/** Parse e contagem de datas (local, sem UTC shift). */

export function parseDataLocal(data?: Date | string | null): Date | null {
  if (data == null || data === '') return null
  if (data instanceof Date) {
    if (!Number.isFinite(data.getTime())) return null
    return new Date(data.getFullYear(), data.getMonth(), data.getDate())
  }
  const s = String(data).trim()
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)
  if (iso) {
    const y = Number(iso[1])
    const m = Number(iso[2])
    const d = Number(iso[3])
    const dt = new Date(y, m - 1, d)
    return Number.isFinite(dt.getTime()) &&
      dt.getFullYear() === y &&
      dt.getMonth() === m - 1 &&
      dt.getDate() === d
      ? dt
      : null
  }
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s)
  if (br) {
    const d = Number(br[1])
    const m = Number(br[2])
    const y = Number(br[3])
    const dt = new Date(y, m - 1, d)
    return Number.isFinite(dt.getTime()) &&
      dt.getFullYear() === y &&
      dt.getMonth() === m - 1 &&
      dt.getDate() === d
      ? dt
      : null
  }
  return null
}

export function formatIsoLocal(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Diferença em dias civis (fim inclusivo opcional). */
export function diasEntre(
  inicio: Date,
  fim: Date,
  opts?: { inclusivo?: boolean },
): number {
  const a = Date.UTC(inicio.getFullYear(), inicio.getMonth(), inicio.getDate())
  const b = Date.UTC(fim.getFullYear(), fim.getMonth(), fim.getDate())
  const diff = Math.floor((b - a) / 86_400_000)
  if (diff < 0) return 0
  return opts?.inclusivo === false ? diff : diff + 1
}

/** Idade completa em anos/meses/dias na data de referência. */
export function idadeCompleta(
  nascimento: Date,
  referencia: Date,
): { anos: number; meses: number; dias: number } {
  let anos = referencia.getFullYear() - nascimento.getFullYear()
  let meses = referencia.getMonth() - nascimento.getMonth()
  let dias = referencia.getDate() - nascimento.getDate()

  if (dias < 0) {
    meses -= 1
    const prev = new Date(referencia.getFullYear(), referencia.getMonth(), 0)
    dias += prev.getDate()
  }
  if (meses < 0) {
    anos -= 1
    meses += 12
  }
  if (anos < 0) return { anos: 0, meses: 0, dias: 0 }
  return { anos, meses, dias }
}

/** Meses completos entre duas datas (regra previdenciária aproximada: 30 dias = 1 mês). */
export function mesesCompletosPorDias(dias: number): number {
  if (dias <= 0) return 0
  return Math.floor(dias / 30)
}
