/**
 * Tipos do extrato CNIS (Prompt Z5).
 */

/** Vínculo / relação previdenciária extraída do CNIS. */
export type CnisVinculoExtraido = {
  empregador: string
  inicio: string | null
  fim: string | null
  tipo_filiado?: string | null
  indicadores?: string[]
  /** Origem da linha (código | haiku | manual). */
  fonte?: 'codigo' | 'haiku' | 'manual'
}

/** Remuneração / contribuição por competência. */
export type CnisRemuneracaoExtraida = {
  /** YYYY-MM */
  competencia: string
  valor: number | null
  vinculo_idx?: number | null
  indicadores?: string[]
  fonte?: 'codigo' | 'haiku' | 'manual'
}

/** Indicador / pendência (PEXT, PREC-MENOR-MIN, AVRC…). */
export type CnisIndicadorExtraido = {
  codigo: string
  descricao?: string | null
  competencia?: string | null
  empregador?: string | null
  contexto?: string | null
  fonte?: 'codigo' | 'haiku' | 'manual'
}

export type CnisExtracaoResultado = {
  nit: string | null
  cpf_segurado: string | null
  nome_segurado: string | null
  vinculos: CnisVinculoExtraido[]
  remuneracoes: CnisRemuneracaoExtraida[]
  indicadores: CnisIndicadorExtraido[]
  usouHaiku: boolean
  avisos: string[]
}

export const INDICADORES_CNIS_CONHECIDOS: Record<string, string> = {
  PEXT: 'Remuneração extemporânea',
  'PREC-MENOR-MIN': 'Remuneração inferior ao salário mínimo',
  'PREC-MENOR-MINIMO': 'Remuneração inferior ao salário mínimo',
  AVRC: 'Aviso de recálculo / averiguação',
  'AVRC-DED': 'Averiguação de dedução',
  'ATEV-VIR': 'Atividade virada / vínculo a verificar',
  'IREC-INDPEND': 'Indicador de pendência de recolhimento',
  'PSEMP-S/REMUN': 'Período sem remuneração informada',
  'IEMP-SEM-REMUN': 'Emprego sem remuneração',
  'IEAN': 'Indicador de anulação',
  'PREC-FALT': 'Falta de remuneração na competência',
}
