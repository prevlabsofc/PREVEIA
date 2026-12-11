'use client'

export const IA_NOVA_CONVERSA_EVENT = 'marple:ia-nova-conversa'

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false
  return /Mac|iPhone|iPad|iPod/.test(navigator.platform) || /\bMac OS X\b/.test(navigator.userAgent)
}

export function modKeyLabel(): string {
  return isMacPlatform() ? '⌘' : 'Ctrl'
}

export function shortcutSidebarToggle(): string {
  return `${modKeyLabel()}+B`
}

export function shortcutNovaConversaIa(): string {
  return `${modKeyLabel()}+Shift+O`
}

export function shortcutNovaConversaIaAlt(): string {
  return 'Alt+N'
}

export function dispatchNovaConversaIa(): void {
  window.dispatchEvent(new CustomEvent(IA_NOVA_CONVERSA_EVENT))
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false
  const el = target.closest('input, textarea, select, [contenteditable="true"]') as HTMLElement | null
  if (!el) return false
  if (el.tagName === 'INPUT') {
    const type = (el as HTMLInputElement).type?.toLowerCase() || 'text'
    if (['button', 'submit', 'checkbox', 'radio', 'range', 'color', 'file', 'image', 'reset'].includes(type)) {
      return false
    }
    if ((el as HTMLInputElement).readOnly || (el as HTMLInputElement).disabled) return false
  }
  if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') {
    if ((el as HTMLTextAreaElement).readOnly || (el as HTMLTextAreaElement).disabled) return false
  }
  if (el.isContentEditable) return true
  return el.getAttribute('contenteditable') === 'true'
}

/** Modal/overlay aberto no layout ou em qualquer página interna. */
export function hasBlockingOverlay(layoutModalOpen = false): boolean {
  if (layoutModalOpen) return true
  if (typeof document === 'undefined') return false
  if (document.querySelector('[role="dialog"]')) return true
  if (document.querySelector('[data-modal-open="true"]')) return true
  return false
}

export function isSidebarToggleShortcut(e: KeyboardEvent): boolean {
  return (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b'
}

export function isNovaConversaShortcut(e: KeyboardEvent): boolean {
  if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'n') return true
  return (e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'o'
}

export function isAtalhosHelpKey(e: KeyboardEvent): boolean {
  return !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && e.key === '?'
}

export const OPEN_NOTIFICATIONS_EVENT = 'marple:open-notifications'

export function dispatchAbrirNotificacoes(): void {
  window.dispatchEvent(new CustomEvent(OPEN_NOTIFICATIONS_EVENT))
}