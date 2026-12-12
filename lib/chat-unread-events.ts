/**
 * Evento de UI para atualizar badges de chat (sidebar, mobile, sininho)
 * assim que `chat_reads` é gravado no cliente.
 */

export const CHAT_UNREAD_REFRESH_EVENT = 'marple:chat-unread-refresh'

export function emitirChatUnreadRefresh() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(CHAT_UNREAD_REFRESH_EVENT))
}
