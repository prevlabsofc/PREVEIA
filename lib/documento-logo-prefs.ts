/**
 * Preferências de logo em documentos (petições, contratos, etc.).
 * Alinhamento: coluna `offices.logo_align` (migration 20270325) + cache local.
 */

export type LogoAlign = 'left' | 'center'

export const LOGO_ALIGN_STORAGE_KEY = 'marple:doc:logo_align'

/** Altura máxima da logo no cabeçalho (~2 cm). */
export const LOGO_MAX_H_CM = 2
/** ~96 dpi: 2 cm ≈ 76 px */
export const LOGO_MAX_H_PX = Math.round((LOGO_MAX_H_CM * 96) / 2.54)

export function normalizarLogoAlign(v: unknown): LogoAlign {
  return v === 'center' ? 'center' : 'left'
}

export function readLogoAlign(): LogoAlign {
  if (typeof window === 'undefined') return 'left'
  try {
    return normalizarLogoAlign(localStorage.getItem(LOGO_ALIGN_STORAGE_KEY))
  } catch {
    return 'left'
  }
}

export function writeLogoAlign(align: LogoAlign): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(LOGO_ALIGN_STORAGE_KEY, normalizarLogoAlign(align))
  } catch {
    /* localStorage indisponível */
  }
}

/** Evento para sincronizar UI após salvar no escritório. */
export const LOGO_ALIGN_UPDATED_EVENT = 'marple:logo-align-updated'
