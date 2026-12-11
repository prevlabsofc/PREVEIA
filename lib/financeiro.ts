/** Tipos e helpers do módulo Financeiro. */

import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'

export type FinanceStatus = 'a_receber' | 'pago' | 'atrasado' | 'cancelado'
export type FinanceTipo = 'entrada' | 'saida'
export type FinanceOrigem = 'honorario' | 'manual' | 'exito'
export type FinanceEtapa = 'inicial' | 'intermediario' | 'final'

export const FINANCE_STATUS_LABEL: Record<FinanceStatus, string> = {
  a_receber: 'A receber',
  pago: 'Pago',
  atrasado: 'Atrasado',
  cancelado: 'Cancelado',
}

export const FINANCE_STATUS_COLOR: Record<FinanceStatus, string> = {
  a_receber: '#3B82F6',
  pago: '#22C55E',
  atrasado: '#EF4444',
  cancelado: '#6B7280',
}

export const FINANCE_ORIGEM_LABEL: Record<FinanceOrigem, string> = {
  honorario: 'Honorário',
  manual: 'Manual',
  exito: 'Êxito',
}

export const FINANCE_ETAPA_LABEL: Record<FinanceEtapa, string> = {
  inicial: 'Iniciais',
  intermediario: 'Intermediários',
  final: 'Finais',
}

export const FORMAS_PAGAMENTO = [
  'PIX',
  'Boleto',
  'Transferência',
  'Cartão',
  'Dinheiro',
  'Cheque',
  'Outro',
] as const

export type FinanceCategoria = {
  id: string
  office_id: string
  nome: string
  tipo: 'entrada' | 'saida' | 'ambos'
  cor: string
  is_system: boolean
}

export type FinanceLancamento = {
  id: string
  office_id: string
  client_id: string | null
  contract_fee_id: string | null
  lawyer_id: string | null
  created_by: string | null
  tipo: FinanceTipo
  origem: FinanceOrigem
  etapa: FinanceEtapa | null
  descricao: string | null
  valor: number
  status: FinanceStatus
  vencimento: string | null
  pago_em: string | null
  forma_pagamento: string | null
  categoria_id: string | null
  comprovante_path: string | null
  comprovante_nome: string | null
  valor_base_calculo: number | null
  percentual_aplicado: number | null
  meta: Record<string, unknown> | null
  created_at: string
  updated_at: string
  /** Joins opcionais */
  client_name?: string | null
  lawyer_name?: string | null
  categoria_nome?: string | null
}

export type FinanceFiltros = {
  periodoInicio?: string
  periodoFim?: string
  lawyerId?: string
  clientId?: string
  status?: FinanceStatus | ''
  tipo?: FinanceTipo | ''
  origem?: FinanceOrigem | ''
  busca?: string
}

export type FinanceResumo = {
  aReceber: number
  recebidosMes: number
  emAtraso: number
  saidasMes: number
  previsao3Meses: { mes: string; label: string; previsto: number; recebido: number }[]
}

export function formatarBRL(valor: number | null | undefined): string {
  const n = Number(valor) || 0
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n)
}

export function formatarDataBR(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = iso.slice(0, 10)
  const [y, m, day] = d.split('-')
  if (!y || !m || !day) return '—'
  return `${day}/${m}/${y}`
}

export function calcularResumo(
  lancamentos: FinanceLancamento[],
  agora = new Date()
): FinanceResumo {
  const ano = agora.getFullYear()
  const mes = agora.getMonth()

  let aReceber = 0
  let recebidosMes = 0
  let emAtraso = 0
  let saidasMes = 0

  const previsaoMap = new Map<string, { previsto: number; recebido: number }>()
  for (let i = 0; i < 3; i++) {
    const d = new Date(ano, mes + i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    previsaoMap.set(key, { previsto: 0, recebido: 0 })
  }

  for (const l of lancamentos) {
    const valor = Number(l.valor) || 0
    if (l.tipo === 'entrada') {
      if (l.status === 'a_receber') aReceber += valor
      if (l.status === 'atrasado') {
        emAtraso += valor
        aReceber += valor
      }
      if (l.status === 'pago' && l.pago_em) {
        const pago = new Date(l.pago_em)
        if (pago.getFullYear() === ano && pago.getMonth() === mes) {
          recebidosMes += valor
        }
      }
    } else if (l.tipo === 'saida') {
      const ref = l.pago_em || l.created_at
      const d = new Date(ref)
      if (d.getFullYear() === ano && d.getMonth() === mes && l.status !== 'cancelado') {
        saidasMes += valor
      }
    }

    if (l.tipo === 'entrada' && l.status !== 'cancelado') {
      const refDate = l.vencimento || l.pago_em || l.created_at
      if (refDate) {
        const d = new Date(refDate)
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
        const bucket = previsaoMap.get(key)
        if (bucket) {
          if (l.status === 'pago') bucket.recebido += valor
          else bucket.previsto += valor
        }
      }
    }
  }

  const mesesLabel = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
  const previsao3Meses = Array.from(previsaoMap.entries()).map(([mesKey, v]) => {
    const [y, m] = mesKey.split('-')
    const mi = Number(m) - 1
    return {
      mes: mesKey,
      label: `${mesesLabel[mi]}/${String(y).slice(2)}`,
      previsto: v.previsto,
      recebido: v.recebido,
    }
  })

  return { aReceber, recebidosMes, emAtraso, saidasMes, previsao3Meses }
}

export function filtrarLancamentos(
  lista: FinanceLancamento[],
  filtros: FinanceFiltros
): FinanceLancamento[] {
  return lista.filter((l) => {
    if (filtros.status && l.status !== filtros.status) return false
    if (filtros.tipo && l.tipo !== filtros.tipo) return false
    if (filtros.origem && l.origem !== filtros.origem) return false
    if (filtros.lawyerId && l.lawyer_id !== filtros.lawyerId) return false
    if (filtros.clientId && l.client_id !== filtros.clientId) return false

    if (filtros.periodoInicio || filtros.periodoFim) {
      const ref = (l.vencimento || l.created_at || '').slice(0, 10)
      if (filtros.periodoInicio && ref < filtros.periodoInicio) return false
      if (filtros.periodoFim && ref > filtros.periodoFim) return false
    }

    if (filtros.busca?.trim()) {
      const q = filtros.busca.trim().toLowerCase()
      const hay = [
        l.descricao,
        l.client_name,
        l.lawyer_name,
        l.categoria_nome,
        l.forma_pagamento,
        FINANCE_STATUS_LABEL[l.status],
        FINANCE_ORIGEM_LABEL[l.origem],
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
}

export function calcularExito(
  valorAtrasados: number,
  percentual: number | null | undefined,
  valorFixo?: number | null
): number {
  if (percentual != null && Number.isFinite(percentual)) {
    return Math.round(valorAtrasados * (percentual / 100) * 100) / 100
  }
  if (valorFixo != null && Number.isFinite(valorFixo)) return Number(valorFixo)
  return 0
}

export function exportarFinanceiroExcel(lancamentos: FinanceLancamento[], fileName = 'financeiro-marple.xlsx') {
  const dados = lancamentos.map((l) => ({
    Data: formatarDataBR(l.created_at),
    Vencimento: formatarDataBR(l.vencimento),
    Cliente: l.client_name || '',
    Advogado: l.lawyer_name || '',
    Descrição: l.descricao || '',
    Tipo: l.tipo === 'entrada' ? 'Entrada' : 'Saída',
    Origem: FINANCE_ORIGEM_LABEL[l.origem],
    Etapa: l.etapa ? FINANCE_ETAPA_LABEL[l.etapa] : '',
    Status: FINANCE_STATUS_LABEL[l.status],
    Valor: Number(l.valor) || 0,
    'Forma pagamento': l.forma_pagamento || '',
    Categoria: l.categoria_nome || '',
    'Pago em': formatarDataBR(l.pago_em),
  }))
  const ws = XLSX.utils.json_to_sheet(dados)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Financeiro')
  XLSX.writeFile(wb, fileName)
}

export function exportarFinanceiroPDF(lancamentos: FinanceLancamento[], fileName = 'financeiro-marple.pdf') {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const margin = 40
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text('FINANCEIRO — MARPLE', margin, margin)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text(
    `Total: ${lancamentos.length} lançamentos | Exportado em: ${new Date().toLocaleDateString('pt-BR')}`,
    margin,
    margin + 18
  )
  doc.setLineWidth(0.5)
  doc.line(margin, margin + 26, 555, margin + 26)

  let y = margin + 44
  lancamentos.forEach((l, i) => {
    if (y > 760) {
      doc.addPage()
      y = margin
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.text(
      `${i + 1}. ${l.descricao || l.client_name || 'Lançamento'} — ${formatarBRL(l.valor)}`,
      margin,
      y
    )
    y += 13
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.text(
      `Status: ${FINANCE_STATUS_LABEL[l.status]} | ${l.tipo} | ${FINANCE_ORIGEM_LABEL[l.origem]} | Venc.: ${formatarDataBR(l.vencimento)} | Cliente: ${l.client_name || '—'} | Adv.: ${l.lawyer_name || '—'}`,
      margin + 8,
      y,
      { maxWidth: 510 }
    )
    y += 20
  })
  doc.save(fileName)
}
