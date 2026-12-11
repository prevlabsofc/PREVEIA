'use client'

/**
 * Tipos e utilitários para o Chat Interno v2.
 * Conversas pessoais/DM (1×1), grupos e canal Geral.
 */

import { useEffect, useState } from 'react'

/** Largura máxima (px) para layout mobile estilo WhatsApp (lista ↔ conversa). */
export const CHAT_MOBILE_MAX_WIDTH_PX = 767

/** Espaço inferior ocupado pelo teclado virtual / barra do browser (Visual Viewport API). */
export function calcularInsetInferiorViewport(): number {
  if (typeof window === 'undefined') return 0
  const vv = window.visualViewport
  if (!vv) return 0
  const gap = window.innerHeight - vv.height - vv.offsetTop
  return Math.max(0, Math.round(gap))
}

/** Atualiza inset inferior e flag mobile (< 768px) para o composer fixo no chat. */
export function useChatLayoutMobile() {
  const [isMobile, setIsMobile] = useState(false)
  const [bottomInset, setBottomInset] = useState(0)

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${CHAT_MOBILE_MAX_WIDTH_PX}px)`)
    const onMq = () => setIsMobile(mq.matches)
    onMq()
    mq.addEventListener('change', onMq)

    const vv = window.visualViewport
    const onVv = () => setBottomInset(calcularInsetInferiorViewport())
    onVv()
    vv?.addEventListener('resize', onVv)
    vv?.addEventListener('scroll', onVv)
    window.addEventListener('resize', onVv)

    return () => {
      mq.removeEventListener('change', onMq)
      vv?.removeEventListener('resize', onVv)
      vv?.removeEventListener('scroll', onVv)
      window.removeEventListener('resize', onVv)
    }
  }, [])

  const composerSafePad = `calc(env(safe-area-inset-bottom, 0px) + ${bottomInset}px)`

  return { isMobile, bottomInset, composerSafePad }
}

export type ConversationType = 'private' | 'group' | 'general'

export type ChatMemberRole = 'admin' | 'member'
export type ChatMessageType = 'user' | 'system'

export interface ChatConversation {
  id: string
  office_id: string
  type: ConversationType
  name: string | null
  description?: string | null
  photo_url?: string | null
  /** Papel de parede do grupo (path no bucket chat-fundos ou URL). */
  fundo_url?: string | null
  /** Se true, só admins enviam mensagens (demais só leem). */
  fechado?: boolean | null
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
  role?: ChatMemberRole | null
  joined_at?: string | null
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
  message_type?: ChatMessageType | null
  attachments?: ChatAttachment[] | null
  editado_em?: string | null
  apagada_em?: string | null
}

/** Sentinel de “silenciar sempre” (compatível com JSON / PostgREST). */
export const CHAT_SILENCIO_SEMPRE = '9999-12-31T23:59:59.999Z'

export interface ChatUserPrefs {
  conversation_id: string
  user_id: string
  /** @deprecated use oculta_em */
  hidden_at: string | null
  /** @deprecated use silenciada_ate */
  muted: boolean
  silenciada_ate?: string | null
  oculta_em?: string | null
}

export interface ConversationWithDetails extends ChatConversation {
  members: ConvMember[]
  unreadCount: number
  muted?: boolean
  silenciada_ate?: string | null
  hidden_at?: string | null
  oculta_em?: string | null
}

export function conversaEstaSilenciada(
  conv: Pick<ConversationWithDetails, 'muted' | 'silenciada_ate'> | ChatUserPrefs | null | undefined
): boolean {
  if (!conv) return false
  if (conv.silenciada_ate) {
    const t = new Date(conv.silenciada_ate).getTime()
    if (!Number.isNaN(t) && t > Date.now()) return true
  }
  return Boolean(conv.muted) && !conv.silenciada_ate
}

export function ocultaEmDe(
  conv: Pick<ConversationWithDetails, 'hidden_at' | 'oculta_em'> | ChatUserPrefs | null | undefined
): string | null {
  if (!conv) return null
  return conv.oculta_em || conv.hidden_at || null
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
  return outro?.name || 'Conversa pessoal'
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

function pareceCargoCeoDono(nome: string): boolean {
  const n = nome.trim().toLowerCase()
  return (
    n === 'ceo / dono' ||
    n === 'ceo/dono' ||
    n === 'dono' ||
    n === 'ceo' ||
    n === 'proprietário' ||
    n === 'proprietario'
  )
}

/** Prefere nome do cargo em office_roles; só o owner_id do escritório é CEO/Dono. */
export function cargoExibicaoMembro(opts: {
  roleNome?: string | null
  membershipRole?: string | null
  legacyRole?: string | null
  /** Fonte da verdade: lawyer_id === offices.owner_id */
  isDono?: boolean
}): string {
  // NÃO inferir dono por membershipRole/legacy — só isDono explícito (owner_id).
  const isDono = opts.isDono === true

  const nome = opts.roleNome?.trim()
  if (nome) {
    // Cargo manual/custom permanece; rótulo de sistema CEO só para o dono.
    if (isDono || !pareceCargoCeoDono(nome)) return nome
  }
  if (isDono) return 'CEO / Dono'
  const fromMembership = rotuloCargoChat(opts.membershipRole)
  if (
    fromMembership &&
    fromMembership !== 'Membro' &&
    !pareceCargoCeoDono(fromMembership)
  ) {
    return fromMembership
  }
  return 'Advogado'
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

export function isMensagemSistema(m: ChatMessage): boolean {
  return (m.message_type || 'user') === 'system'
}

export function conversaVisivelParaMim(
  conv: Pick<ConversationWithDetails, 'last_message_at' | 'updated_at' | 'hidden_at' | 'oculta_em'>
): boolean {
  const oculta = ocultaEmDe(conv)
  if (!oculta) return true
  const last = conv.last_message_at || conv.updated_at
  if (!last) return false
  return last > oculta
}

export function agruparMensagens(msgs: ChatMessage[]): MensagemGrupo[] {
  const grupos: MensagemGrupo[] = []
  for (const m of msgs) {
    const day = rotuloDiaMensagem(m.created_at)
    const ultimo = grupos[grupos.length - 1]
    // Mensagens de sistema ficam sozinhas (centradas na UI)
    if (isMensagemSistema(m)) {
      grupos.push({
        key: m.id,
        senderId: m.sender_id,
        senderName: m.sender_name,
        dayLabel: !ultimo || rotuloDiaMensagem(ultimo.items[0].created_at) !== day ? day : null,
        items: [m],
      })
      continue
    }
    const ultimoEhSistema = ultimo && isMensagemSistema(ultimo.items[0])
    const mesmoAutor = !ultimoEhSistema && ultimo && ultimo.senderId === m.sender_id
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
