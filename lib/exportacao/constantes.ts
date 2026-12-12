/**
 * Prompt V / T-04 — exportação completa e retenção pós-cancelamento.
 */

/** Dias que os dados ficam disponíveis para exportação após cancelamento/bloqueio. */
export const DIAS_RETENCAO_POS_CANCELAMENTO = Number(
  process.env.DIAS_RETENCAO_POS_CANCELAMENTO || 30,
)

/**
 * Após ficar bloqueado por falta de pagamento por mais de X dias,
 * inicia a janela de retenção (mesmo efeito do cancelamento efetivo).
 */
export const DIAS_BLOQUEIO_ANTES_RETENCAO = Number(
  process.env.DIAS_BLOQUEIO_ANTES_RETENCAO || 5,
)

/** Aviso no app + e-mail N dias antes da exclusão definitiva. */
export const RETENCAO_CANCELAMENTO_AVISO_D7 = 7
export const RETENCAO_CANCELAMENTO_AVISO_D1 = 1

/** Link assinado do zip de exportação. */
export const EXPORT_LINK_DIAS = 7
export const EXPORT_LINK_SEGUNDOS = EXPORT_LINK_DIAS * 24 * 60 * 60

export const BUCKET_EXPORTACOES = 'exportacoes' as const

export const EXPORT_STATUS = [
  'pendente',
  'processando',
  'pronto',
  'erro',
  'expirado',
] as const

export type ExportStatus = (typeof EXPORT_STATUS)[number]

export const EXPORT_ESCOPO = ['escritorio', 'membro'] as const
export type ExportEscopo = (typeof EXPORT_ESCOPO)[number]
