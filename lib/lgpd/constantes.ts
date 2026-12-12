/** Versão canônica dos Termos / Privacidade — gravada no aceite do cadastro. */
export const TERMOS_VERSAO_ATUAL = '2026-12-12'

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
  'Rascunho — revisar com advogado de LGPD antes de publicar'
