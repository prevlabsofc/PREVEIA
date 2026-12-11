/** Estilos compartilhados para formulários em modais grandes. */
export function modalFormFieldStyle(isLight: boolean) {
  return {
    background: isLight ? '#F8F8F8' : '#1a1a16',
    color: isLight ? '#1E1E1E' : '#ffffff',
    border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.12)',
  } as const
}

export const MODAL_FIELD_CLASS =
  'modal-form-input w-full rounded-xl px-3 text-sm outline-none transition-colors'

export const MODAL_LABEL_CLASS = 'modal-form-label block text-xs font-semibold'

export const MODAL_FIELD_GAP_CLASS = 'space-y-4'