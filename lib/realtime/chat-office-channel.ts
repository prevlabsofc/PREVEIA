import { sendBroadcast } from '@/lib/realtime/channel-manager'

/** Canal Realtime Broadcast do chat por escritório (sem postgres_changes / WAL). */

export function chatOfficeChannelName(officeId: string) {
  return `chat_bc_office_${officeId}`
}

export const ChatBcEvent = {
  NOVA_MSG: 'nova_msg',
  LEITURA: 'leitura',
  CONV_REFRESH: 'conv_refresh',
  EQUIPE_REFRESH: 'equipe_refresh',
} as const

export type ChatBcNovaMsgPayload = {
  msg: Record<string, unknown>
}

export type ChatBcLeituraPayload = {
  conversation_id: string
  user_id: string
  last_read_at: string
}

export async function emitChatOfficeBroadcast(
  officeId: string,
  event: string,
  payload: Record<string, unknown>,
) {
  if (!officeId) return
  await sendBroadcast(chatOfficeChannelName(officeId), event, payload)
}