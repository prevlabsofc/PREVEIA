import { reaisPorExtenso } from '@/lib/modelos/valor-extenso'
import {
  PARCELAS_DEFESO,
  SALARIO_MINIMO_DEFESO_2026,
} from '@/lib/seguro-defeso/constantes'

export function formatarReaisDefeso(valor: number): string {
  return valor.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export type ValorCausaDefeso = {
  valorParcela: number
  parcelas: number
  totalDevido: number
  totalRecebido: number
  saldo: number
  valorParcelaFmt: string
  totalDevidoFmt: string
  totalRecebidoFmt: string
  saldoFmt: string
  saldoExtenso: string
}

/**
 * Valor da causa = (parcelas × salário mínimo) − valor já recebido.
 * Salário mínimo: SALARIO_MINIMO_DEFESO_2026 (Decreto 12.797/2025).
 */
export function calcularValorCausaDefeso(opts?: {
  parcelasDevidas?: number
  valorJaRecebido?: number
}): ValorCausaDefeso {
  const parcelas = opts?.parcelasDevidas ?? PARCELAS_DEFESO
  const valorParcela = SALARIO_MINIMO_DEFESO_2026
  const totalDevido = valorParcela * parcelas
  const totalRecebido = Math.max(0, Number(opts?.valorJaRecebido ?? 0) || 0)
  const saldo = Math.max(0, totalDevido - totalRecebido)
  return {
    valorParcela,
    parcelas,
    totalDevido,
    totalRecebido,
    saldo,
    valorParcelaFmt: formatarReaisDefeso(valorParcela),
    totalDevidoFmt: formatarReaisDefeso(totalDevido),
    totalRecebidoFmt: formatarReaisDefeso(totalRecebido),
    saldoFmt: formatarReaisDefeso(saldo),
    saldoExtenso: reaisPorExtenso(saldo),
  }
}
