/** Honorários por etapa do contrato (por cliente). */

export type EtapaHonorario = 'inicial' | 'intermediario' | 'final'
export type TipoHonorarioFee = 'percentual' | 'fixo'

export interface ContractFeeRow {
  id?: string
  client_id: string
  contract_id?: string | null
  etapa: EtapaHonorario
  tipo: TipoHonorarioFee | null
  valor: number | null
  descricao: string | null
}

export interface HonorarioBlocoForm {
  etapa: EtapaHonorario
  tipo: TipoHonorarioFee | ''
  /** Texto do input (máscara). */
  valorTexto: string
  /** Valor numérico limpo (percentual ou reais). */
  valor: number | null
  descricao: string
}

export const ETAPAS_HONORARIO: {
  etapa: EtapaHonorario
  titulo: string
  placeholderDesc: string
}[] = [
  {
    etapa: 'inicial',
    titulo: 'Honorários iniciais',
    placeholderDesc: 'Ex.: na assinatura',
  },
  {
    etapa: 'intermediario',
    titulo: 'Honorários intermediários',
    placeholderDesc: 'Ex.: sobre atrasados',
  },
  {
    etapa: 'final',
    titulo: 'Honorários finais',
    placeholderDesc: 'Ex.: êxito',
  },
]

export function blocoVazio(etapa: EtapaHonorario): HonorarioBlocoForm {
  return { etapa, tipo: '', valorTexto: '', valor: null, descricao: '' }
}

export function blocosIniciais(): HonorarioBlocoForm[] {
  return ETAPAS_HONORARIO.map((e) => blocoVazio(e.etapa))
}

/** Máscara de percentual: dígitos + vírgula/ponto, até 2 casas. */
export function formatarPercentualInput(raw: string): string {
  const limpo = raw.replace(/[^\d.,]/g, '')
  if (!limpo) return ''
  const normalizado = limpo.replace(',', '.')
  const partes = normalizado.split('.')
  const inteiro = partes[0].replace(/\D/g, '').slice(0, 3)
  if (partes.length === 1) return inteiro
  const decimal = partes.slice(1).join('').replace(/\D/g, '').slice(0, 2)
  return decimal.length ? `${inteiro},${decimal}` : `${inteiro},`
}

export function parsePercentualInput(texto: string): number | null {
  const t = texto.trim().replace('%', '').replace(',', '.')
  if (!t) return null
  const n = Number(t)
  if (!Number.isFinite(n) || n < 0) return null
  return n
}

export function formatarPercentualExibicao(valor: number | null | undefined): string {
  if (valor == null || !Number.isFinite(valor)) return ''
  return String(valor).replace('.', ',')
}

export function rowParaBloco(row: Partial<ContractFeeRow> | null | undefined, etapa: EtapaHonorario): HonorarioBlocoForm {
  if (!row) return blocoVazio(etapa)
  const tipo = row.tipo === 'percentual' || row.tipo === 'fixo' ? row.tipo : ''
  const valor = row.valor != null && Number.isFinite(Number(row.valor)) ? Number(row.valor) : null
  let valorTexto = ''
  if (valor != null) {
    if (tipo === 'percentual') valorTexto = formatarPercentualExibicao(valor)
    else if (tipo === 'fixo') {
      const centavos = Math.round(valor * 100)
      valorTexto = centavos
        ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor)
        : ''
    }
  }
  return {
    etapa,
    tipo,
    valorTexto,
    valor,
    descricao: row.descricao?.trim() || '',
  }
}

/** True se o bloco tem algum dado útil para persistir. */
export function blocoTemDados(b: HonorarioBlocoForm): boolean {
  return Boolean(b.tipo || b.valor != null || b.descricao.trim())
}
