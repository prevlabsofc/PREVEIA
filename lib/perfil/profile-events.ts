/** Eventos window para revalidar providers (sem polling). */

export const PROFILE_UPDATED_EVENT = 'marple:profile-updated'
export const OFFICE_UPDATED_EVENT = 'marple:office-updated'

export function emitProfileUpdated() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT))
}

export function emitOfficeUpdated() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(OFFICE_UPDATED_EVENT))
}
