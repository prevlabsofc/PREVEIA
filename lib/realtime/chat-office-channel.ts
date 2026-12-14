import { sendBroadcast } from '@/lib/realtime/channel-manager'

/** Canal Realtime Broadcast do chat por escritório (sem postgres_changes / WAL). */

export function chatOfficeChannelName(officeId: string) {
  return `chat_bc_office_${officeId}`
}

export const ChatBcEvent = {
  NOVA_MSG: 'nova_msg',
  DIGITANDO: 'digitando',
  LEITURA: 'leitura',
  CONV_REFRESH: 'conv_refresh',
  EQUIPE_REFRESH: 'equipe_refresh',
} as const

export type ChatBcNovaMsgPayload = {
  msg: Record<string, unknown>
}

export type ChatBcDigitandoPayload = {
  conversation_id: string
  user_id: string
  name?: string | null
  typing: boolean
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
  try {
    await sendBroadcast(chatOfficeChannelName(officeId), event, payload)
  } catch {
    // Realtime é best-effort; não quebra envio/UI do chat
  }
}

export async function emitChatDigitando(
  officeId: string,
  payload: ChatBcDigitandoPayload,
) {
  await emitChatOfficeBroadcast(officeId, ChatBcEvent.DIGITANDO, {
    ...payload,
  })
}
