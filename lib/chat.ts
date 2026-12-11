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

export type ChatAttachment = {
  id: string
  name: string
  mime: string
  size: number
  path: string
  kind: string
  url?: string | null
  previewUrl?: string | null
}

export interface ChatMessage {
  id: string
  conversation_id: string
  sender_id: string
  sender_name: string | null
  content: string
  created_at: string
  attachments?: ChatAttachment[] | null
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

/** Rótulo de cargo legível (legado office_members.role / lawyers.office_role). */
export function rotuloCargoChat(cargo: string | null | undefined): string {
  if (!cargo) return ''
  const key = cargo.trim().toLowerCase()
  const mapa: Record<string, string> = {
    socio: 'Sócio',
    advogado: 'Advogado',
    secretaria: 'Secretária',
    estagiario: 'Estagiário',
    dono: 'CEO / Dono',
    owner: 'CEO / Dono',
    gestor: 'Gestor',
    member: 'Membro',
    membro: 'Membro',
  }
  return mapa[key] ?? cargo
}

/** Prefere nome do cargo em office_roles; evita confundir todos com CEO/Dono. */
export function cargoExibicaoMembro(opts: {
  roleNome?: string | null
  membershipRole?: string | null
  legacyRole?: string | null
}): string {
  const nome = opts.roleNome?.trim()
  if (nome) return nome
  const fromMembership = rotuloCargoChat(opts.membershipRole)
  if (fromMembership && fromMembership !== 'Membro') return fromMembership
  return rotuloCargoChat(opts.legacyRole)
}

/** Separador de data nas mensagens: Hoje / Ontem / DD/MM. */
export function rotuloDiaMensagem(iso: string): string {
  const d = new Date(iso)
  const hoje = new Date()
  if (d.toDateString() === hoje.toDateString()) return 'Hoje'
  const ontem = new Date(hoje)
  ontem.setDate(hoje.getDate() - 1)
  if (d.toDateString() === ontem.toDateString()) return 'Ontem'
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

/** Agrupa mensagens seguidas do mesmo autor no mesmo dia. */
export type MensagemGrupo = {
  key: string
  senderId: string
  senderName: string | null
  dayLabel: string | null
  items: ChatMessage[]
}

export function agruparMensagens(msgs: ChatMessage[]): MensagemGrupo[] {
  const grupos: MensagemGrupo[] = []
  for (const m of msgs) {
    const day = rotuloDiaMensagem(m.created_at)
    const ultimo = grupos[grupos.length - 1]
    const mesmoAutor = ultimo && ultimo.senderId === m.sender_id
    const mesmoDia =
      ultimo &&
      ultimo.items[0] &&
      rotuloDiaMensagem(ultimo.items[0].created_at) === day
    if (mesmoAutor && mesmoDia && ultimo) {
      ultimo.items.push(m)
    } else {
      grupos.push({
        key: m.id,
        senderId: m.sender_id,
        senderName: m.sender_name,
        dayLabel: !ultimo || rotuloDiaMensagem(ultimo.items[0].created_at) !== day ? day : null,
        items: [m],
      })
    }
  }
  return grupos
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
