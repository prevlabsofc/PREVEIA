/**
 * Realtime enxuto — exports canônicos.
 *
 * Consumidores:
 * - Chat: useChatOfficeChannel / emitChatOfficeBroadcast / emitChatDigitando
 * - Unread: subscribeChatUnreadBadge (lib/chat-unread-realtime)
 * - Notificações: useNotificationsChannel (filtro lawyer_id)
 * - Presence: iniciarPresencaConversa (lib/chat-presence)
 */

export {
  acquireChannel,
  pauseAllManagedChannels,
  resumeAllManagedChannels,
  sendBroadcast,
  getManagedChannelCount,
  getManagedChannel,
  type AcquireChannelOpts,
} from '@/lib/realtime/channel-manager'

export {
  useChannel,
  useChatOfficeChannel,
  useNotificationsChannel,
  useConversationPresenceChannel,
} from '@/lib/realtime/useChannel'

export {
  ChatBcEvent,
  chatOfficeChannelName,
  emitChatOfficeBroadcast,
  emitChatDigitando,
  type ChatBcNovaMsgPayload,
  type ChatBcDigitandoPayload,
  type ChatBcLeituraPayload,
} from '@/lib/realtime/chat-office-channel'
