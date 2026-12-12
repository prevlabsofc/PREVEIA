import 'server-only'

/**
 * Cálculo de datas de prazo (dias úteis / corridos) — código, não IA.
 * Dias úteis: exclui sábado e domingo (sem calendário de feriados).
 */

export type ContagemPrazo = 'uteis' | 'corridos'

function parseDataLocal(isoDate: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim().slice(0, 10))
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const dt = new Date(y, mo - 1, d, 12, 0, 0)
  return Number.isNaN(dt.getTime()) ? null : dt
}

function formatIsoLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function formatBr(d: Date): string {
  return d.toLocaleDateString('pt-BR')
}

function isFimDeSemana(d: Date): boolean {
  const day = d.getDay()
  return day === 0 || day === 6
}

/** Soma N dias corridos a partir de dataBase (inclusive do dia seguinte). */
export function somarDiasCorridos(dataBase: string, dias: number): string | null {
  const base = parseDataLocal(dataBase)
  if (!base || !Number.isFinite(dias) || dias < 0) return null
  const out = new Date(base)
  out.setDate(out.getDate() + Math.floor(dias))
  return formatIsoLocal(out)
}

/** Soma N dias úteis (pula sáb/dom) a partir do dia seguinte à dataBase. */
export function somarDiasUteis(dataBase: string, dias: number): string | null {
  const base = parseDataLocal(dataBase)
  if (!base || !Number.isFinite(dias) || dias < 0) return null
  const n = Math.floor(dias)
  if (n === 0) return formatIsoLocal(base)
  const cursor = new Date(base)
  let restantes = n
  while (restantes > 0) {
    cursor.setDate(cursor.getDate() + 1)
    if (!isFimDeSemana(cursor)) restantes -= 1
  }
  return formatIsoLocal(cursor)
}

export type CalculoPrazo = {
  dataBase: string
  dias: number
  contagem: ContagemPrazo
  dataPrazo: string
  /** Texto para cartão de confirmação / chat. */
  resumo: string
}

export function calcularDataPrazo(opts: {
  dataBase: string
  dias: number
  contagem: ContagemPrazo
}): CalculoPrazo | null {
  const dataBase = opts.dataBase.trim().slice(0, 10)
  const dias = Math.floor(Number(opts.dias))
  if (!dataBase || !Number.isFinite(dias) || dias < 0) return null

  const dataPrazo =
    opts.contagem === 'uteis'
      ? somarDiasUteis(dataBase, dias)
      : somarDiasCorridos(dataBase, dias)
  if (!dataPrazo) return null

  const baseDt = parseDataLocal(dataBase)
  const fimDt = parseDataLocal(dataPrazo)
  if (!baseDt || !fimDt) return null

  const tipo =
    opts.contagem === 'uteis' ? `${dias} dia(s) útil(eis)` : `${dias} dia(s) corrido(s)`
  const resumo = `Base ${formatBr(baseDt)} + ${tipo} → vencimento ${formatBr(fimDt)} (sem feriados no calendário).`

  return {
    dataBase,
    dias,
    contagem: opts.contagem,
    dataPrazo,
    resumo,
  }
}

export function resolverDataPrazoInput(input: {
  data_prazo?: string | null
  data_base?: string | null
  dias?: number | null
  contagem?: ContagemPrazo | null
}): { dataPrazo: string; calculo: CalculoPrazo | null } | { erro: string } {
  const explicito = input.data_prazo?.trim().slice(0, 10) || null
  if (explicito && parseDataLocal(explicito)) {
    return { dataPrazo: explicito, calculo: null }
  }

  const base = input.data_base?.trim().slice(0, 10) || null
  const dias = input.dias != null ? Number(input.dias) : NaN
  const contagem: ContagemPrazo =
    input.contagem === 'uteis' || input.contagem === 'corridos'
      ? input.contagem
      : 'uteis'

  if (!base || !Number.isFinite(dias)) {
    return {
      erro:
        'Informe data_prazo (AAAA-MM-DD) ou data_base + dias (+ contagem uteis|corridos).',
    }
  }

  const calculo = calcularDataPrazo({ dataBase: base, dias, contagem })
  if (!calculo) return { erro: 'Não foi possível calcular a data do prazo.' }
  return { dataPrazo: calculo.dataPrazo, calculo }
}
