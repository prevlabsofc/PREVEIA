/**
 * Captura da tela com html2canvas, mascarando campos de texto (PROMPT Y).
 */

import html2canvas from 'html2canvas'

const MASK_ATTR = 'data-marple-feedback-mask'

function mascararCampos(): () => void {
  const nodes = Array.from(
    document.querySelectorAll<HTMLElement>(
      'input, textarea, [contenteditable="true"], [contenteditable=""]',
    ),
  )
  const restaurar: Array<() => void> = []

  for (const el of nodes) {
    if (el.getAttribute(MASK_ATTR)) continue
    el.setAttribute(MASK_ATTR, '1')

    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const prevValue = el.value
      const prevVisibility = el.style.visibility
      // Esconde o valor real na captura (não mexer em input.type — é read-only no DOM tipado)
      el.style.visibility = 'hidden'
      restaurar.push(() => {
        el.style.visibility = prevVisibility
        el.value = prevValue
        el.removeAttribute(MASK_ATTR)
      })
      continue
    }

    const prevFilter = el.style.filter
    const prevColor = el.style.color
    el.style.filter = 'blur(6px)'
    el.style.color = 'transparent'
    restaurar.push(() => {
      el.style.filter = prevFilter
      el.style.color = prevColor
      el.removeAttribute(MASK_ATTR)
    })
  }

  return () => {
    for (const fn of restaurar) fn()
  }
}

/** Retorna data URL JPEG (compacta) ou null se falhar. */
export async function capturarTelaMascarada(): Promise<string | null> {
  if (typeof document === 'undefined') return null
  const limpar = mascararCampos()
  try {
    const canvas = await html2canvas(document.body, {
      useCORS: true,
      allowTaint: true,
      logging: false,
      scale: Math.min(window.devicePixelRatio || 1, 1.25),
      windowWidth: document.documentElement.clientWidth,
      windowHeight: document.documentElement.clientHeight,
      ignoreElements: (el) => {
        if (!(el instanceof HTMLElement)) return false
        return (
          el.classList.contains('marple-support-fab') ||
          el.getAttribute('data-marple-feedback-modal') === '1'
        )
      },
    })
    // Limita tamanho (~1.5MB alvo)
    let quality = 0.72
    let dataUrl = canvas.toDataURL('image/jpeg', quality)
    while (dataUrl.length > 1_800_000 && quality > 0.35) {
      quality -= 0.1
      dataUrl = canvas.toDataURL('image/jpeg', quality)
    }
    return dataUrl
  } catch (e) {
    console.warn('[feedback] captura de tela falhou', e)
    return null
  } finally {
    limpar()
  }
}
