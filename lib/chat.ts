/**
 * Tipos e utilitários para o Chat Interno v2.
 * Conversas privadas (1×1), grupos e canal Geral.
 */

export type ConversationType = 'private' | 'group' | 'general'

export interface ChatConversation {
  id: string
  office_id: string
  type: ConversationType
  name: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  last_message_content: string | null
  last_message_sender: string | null
  last_message_at: string | null
}

export interface ConvMember {
  user_id: string
  name: string | null
  cargo: string | null
  logo_url: string | null
}

export interface ChatMessage {
  id: string
  conversation_id: string
  sender_id: string
  sender_name: string | null
  content: string
  created_at: string
}

export interface ConversationWithDetails extends ChatConversation {
  members: ConvMember[]
  unreadCount: number
}

/** Exibe iniciais de um nome (máx. 2 letras). */
export function iniciais(nome: string | null | undefined): string {
  if (!nome) return '?'
  return nome
    .split(' ')
    .map(w => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

/** Formata hora HH:MM. */
export function formatarHora(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** Formata data curta: hoje → HH:MM, ontem → "Ontem", antes → DD/MM. */
export function formatarDataCurta(iso: string): string {
  const d = new Date(iso)
  const hoje = new Date()
  if (d.toDateString() === hoje.toDateString()) return formatarHora(iso)
  const ontem = new Date(hoje)
  ontem.setDate(hoje.getDate() - 1)
  if (d.toDateString() === ontem.toDateString()) return 'Ontem'
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

/** Nome de exibição de uma conversa para o usuário `meId`. */
export function nomeConversa(
  conv: ChatConversation,
  members: ConvMember[],
  meId: string
): string {
  if (conv.type === 'general') return conv.name || 'Geral'
  if (conv.type === 'group') return conv.name || 'Grupo sem nome'
  // private: nome do outro participante
  const outro = members.find(m => m.user_id !== meId)
  return outro?.name || 'Conversa privada'
}

/** Rótulo de cargo legível. */
export function rotuloCargoChat(cargo: string | null | undefined): string {
  const mapa: Record<string, string> = {
    socio: 'Sócio',
    advogado: 'Advogado',
    secretaria: 'Secretária',
    estagiario: 'Estagiário',
  }
  return cargo ? (mapa[cargo] ?? cargo) : ''
}

/** Mescla listas de mensagens por id sem duplicar. */
export function mesclarMensagens(
  anteriores: ChatMessage[],
  novas: ChatMessage[]
): ChatMessage[] {
  const porId = new Map(anteriores.map(m => [m.id, m]))
  for (const m of novas) porId.set(m.id, m)
  return [...porId.values()].sort((a, b) =>
    a.created_at.localeCompare(b.created_at)
  )
}
