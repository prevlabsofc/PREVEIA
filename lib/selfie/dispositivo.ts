/** Detecta celular/tablet para preferir `capture="user"` em vez da webcam. */
export function isDispositivoMovel(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false

  const ua = navigator.userAgent || ''
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    return true
  }

  // iPadOS 13+ pode se passar por Mac; touch + tela estreita ≈ mobile.
  const touch = (navigator.maxTouchPoints || 0) > 1
  const estreita = window.matchMedia('(max-width: 1024px)').matches
  return touch && estreita
}
