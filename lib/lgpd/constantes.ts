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

export const ACOES_ACESSO_DOC = ['visualizacao', 'download'] as const
export type AcaoAcessoDoc = (typeof ACOES_ACESSO_DOC)[number]
