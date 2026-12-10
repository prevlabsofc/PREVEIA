import { TIPOS_BENEFICIO_CHECKLIST } from '@/lib/checklist-inss'

/** Tipos de ação/benefício para objeto do contrato (checklist + extras). */
export const TIPOS_ACAO_CONTRATO_ADICIONAIS = [
  'Aposentadoria por Tempo de Contribuição',
  'Aposentadoria por Idade (Urbana)',
  'Auxílio-Acidente',
  'Revisão de Benefício',
]

export const TIPOS_ACAO_CONTRATO = [
  ...TIPOS_BENEFICIO_CHECKLIST,
  ...TIPOS_ACAO_CONTRATO_ADICIONAIS,
]

export const OUTRO_TIPO_ACAO = 'Outro'

export function validarTipoAcaoContrato(valor: string): string | null {
  const v = valor.trim()
  if (!v) return 'Informe o tipo de ação / benefício.'
  if (/^\d+$/.test(v)) return 'Tipo de ação inválido: não pode ser só números.'
  if (/^(.)\1*$/.test(v)) {
    return 'Tipo de ação inválido: caractere repetido não é um tipo válido.'
  }
  return null
}
