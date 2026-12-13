/** Constantes MODELOS-PRONTOS (Custódio + genéricos). */

export const BUCKET_MODELOS_BASE = 'modelos-base' as const

export const CNPJ_CUSTODIO = '26591251000181' as const

export const CHAVES_MODELO = [
  'contrato-honorarios',
  'procuracao-adulto',
  'procuracao-a-rogo',
  'procuracao-menor-incapaz',
] as const

export type ChaveModelo = (typeof CHAVES_MODELO)[number]

export const FAMILIAS_MODELO = ['custodio', 'generico', 'proprio'] as const
export type FamiliaModelo = (typeof FAMILIAS_MODELO)[number]

export const PLACEHOLDER_CAMPO_VAZIO = '______________' as const

export const MESES_EXTENSO = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const

export const HONORARIOS_KEYS = [
  'min_adm_aposentadorias',
  'min_adm_auxilio_acidente',
  'min_adm_bit',
  'min_adm_inclusao',
  'min_adm_ppb',
  'min_adm_reclusao',
  'min_adm_sm_especial',
  'min_jud_aposentadorias',
  'min_jud_auxilio_acidente',
  'min_jud_bit',
  'min_jud_inclusao',
  'min_jud_reclusao',
  'min_jud_sm_especial',
  'min_sm_diversos',
  'inicial_desconto_indevido',
] as const

export type HonorarioKey = (typeof HONORARIOS_KEYS)[number]

export const TITULOS_MODELO: Record<ChaveModelo, string> = {
  'contrato-honorarios': 'Contrato de Honorários',
  'procuracao-adulto': 'Procuração — Adulto',
  'procuracao-a-rogo': 'Procuração — A Rogo',
  'procuracao-menor-incapaz': 'Procuração — Menor / Incapaz',
}

export const CATEGORIA_POR_CHAVE: Record<ChaveModelo, string> = {
  'contrato-honorarios': 'contrato',
  'procuracao-adulto': 'procuracao',
  'procuracao-a-rogo': 'procuracao',
  'procuracao-menor-incapaz': 'procuracao',
}

export function cnpjSomenteDigitosLocal(v: string | null | undefined): string {
  return String(v || '').replace(/\D/g, '')
}

export function ehEscritorioCustodio(opts: {
  nome?: string | null
  cnpj?: string | null
}): boolean {
  const dig = cnpjSomenteDigitosLocal(opts.cnpj)
  if (dig === CNPJ_CUSTODIO) return true
  const nome = String(opts.nome || '').toLowerCase()
  return /cust[oó]dio/.test(nome)
}
