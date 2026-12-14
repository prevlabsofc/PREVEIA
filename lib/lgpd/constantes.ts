/** Versão canônica dos Termos / Privacidade / DPA — gravada no aceite do cadastro. */
export const TERMOS_VERSAO_ATUAL = '2026-12-13'

export const RETENCAO_MESES_PADRAO = 12
export const RETENCAO_AVISO_DIAS = 7

/** Categorias de documentos sensíveis para log de acesso. */
export const CATEGORIAS_DOC_SENSIVEL = [
  'laudo',
  'pericia',
  'cnis',
  'sensivel',
  'outro',
] as const

export type CategoriaDocSensivel = (typeof CATEGORIAS_DOC_SENSIVEL)[number]

export const RASCUNHO_LGPD_BANNER =
  'Minuta — validar com advogado antes de cobrar clientes'

/**
 * Faixa pública de aviso de minuta em /termos e /privacidade.
 * Desligar em produção após validação jurídica: NEXT_PUBLIC_MOSTRAR_AVISO_MINUTA=0
 * (ausente ou "1"/"true" → mostra; "0"/"false" → oculta).
 */
export function mostrarAvisoMinutaLgpd(): boolean {
  const raw = process.env.NEXT_PUBLIC_MOSTRAR_AVISO_MINUTA
  if (raw == null || raw === '') return true
  const v = raw.trim().toLowerCase()
  return v !== '0' && v !== 'false' && v !== 'no' && v !== 'off'
}

export const ACOES_ACESSO_DOC = ['visualizacao', 'download'] as const
export type AcaoAcessoDoc = (typeof ACOES_ACESSO_DOC)[number]
