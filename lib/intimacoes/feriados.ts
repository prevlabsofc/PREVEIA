/**
 * Feriados nacionais brasileiros (fixos + móveis via Páscoa).
 * Usado no cálculo de dias úteis de intimações — código, não IA.
 */

import { formatIsoLocal, parseDataLocal } from '@/lib/calculos-previdenciarios'

/** Algoritmo de Meeus/Jones/Butcher — domingo de Páscoa (calendário gregoriano). */
export function pascoa(ano: number): Date {
  const a = ano % 19
  const b = Math.floor(ano / 100)
  const c = ano % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(ano, mes - 1, dia)
}

function addDays(d: Date, n: number): Date {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  out.setDate(out.getDate() + n)
  return out
}

/** Feriados nacionais (Lei 9.093/95 + móveis usuais no Judiciário federal). */
export function feriadosNacionaisDoAno(ano: number): Map<string, string> {
  const map = new Map<string, string>()
  const fixos: Array<[number, number, string]> = [
    [1, 1, 'Confraternização Universal'],
    [4, 21, 'Tiradentes'],
    [5, 1, 'Dia do Trabalho'],
    [9, 7, 'Independência'],
    [10, 12, 'Nossa Senhora Aparecida'],
    [11, 2, 'Finados'],
    [11, 15, 'Proclamação da República'],
    [11, 20, 'Dia da Consciência Negra'],
    [12, 25, 'Natal'],
  ]
  for (const [mes, dia, nome] of fixos) {
    map.set(formatIsoLocal(new Date(ano, mes - 1, dia)), nome)
  }

  const easter = pascoa(ano)
  map.set(formatIsoLocal(addDays(easter, -48)), 'Carnaval (segunda)')
  map.set(formatIsoLocal(addDays(easter, -47)), 'Carnaval (terça)')
  map.set(formatIsoLocal(addDays(easter, -2)), 'Sexta-feira Santa')
  map.set(formatIsoLocal(addDays(easter, 60)), 'Corpus Christi')

  return map
}

const cacheFeriados = new Map<number, Map<string, string>>()

export function nomeFeriadoNacional(data: Date | string): string | null {
  const dt = typeof data === 'string' ? parseDataLocal(data) : data
  if (!dt) return null
  const ano = dt.getFullYear()
  let mapa = cacheFeriados.get(ano)
  if (!mapa) {
    mapa = feriadosNacionaisDoAno(ano)
    cacheFeriados.set(ano, mapa)
  }
  return mapa.get(formatIsoLocal(dt)) || null
}

export function isFeriadoNacional(data: Date | string): boolean {
  return nomeFeriadoNacional(data) != null
}

export function isFimDeSemana(data: Date): boolean {
  const day = data.getDay()
  return day === 0 || day === 6
}

/** Dia útil = não é sábado/domingo nem feriado nacional. */
export function isDiaUtil(data: Date): boolean {
  if (isFimDeSemana(data)) return false
  return !isFeriadoNacional(data)
}
