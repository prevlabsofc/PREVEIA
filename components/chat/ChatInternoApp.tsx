'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createClientComponentClient } from '@/lib/supabase/client'
import { useChannel } from '@/lib/realtime/useChannel'
import {
  ChatBcEvent,
  chatOfficeChannelName,
  emitChatDigitando,
  emitChatOfficeBroadcast,
  type ChatBcDigitandoPayload,
  type ChatBcLeituraPayload,
  type ChatBcNovaMsgPayload,
} from '@/lib/realtime/chat-office-channel'
import { useAuth } from '@/components/auth/AuthProvider'
import { useLawyerProfile } from '@/components/perfil/LawyerProfileProvider'
import { useSearchParams, useRouter } from 'next/navigation'
import {
  MessageSquare,
  Plus,
  Search,
  Send,
  AlertCircle,
  X,
  Loader2,
  ArrowLeft,
  MoreVertical,
  Smile,
  Check,
  CheckCheck,
  ChevronDown,
  Paperclip,
  Camera,
  BellOff,
  Users,
} from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { CadastroIncompletoCard } from '@/components/cadastro/CadastroIncompletoCard'
import { useCadastroIncompleto } from '@/components/cadastro/CadastroIncompletoProvider'
import { useOfficeScope } from '@/components/office/OfficeProvider'
import { carregarMembrosEscritorio, officeIdsComFiliais } from '@/lib/equipe'
import { nomeExibicao } from '@/lib/nome-exibicao'
import {
  agruparMensagens,
  cargoExibicaoMembro,
  conversaEstaSilenciada,
  conversaVisivelParaMim,
  formatarDataCurta,
  formatarHora,
  iniciais,
  isMensagemSistema,
  mesclarMensagens,
  nomeConversa,
  ocultaEmDe,
  type ChatConversation,
  type ChatMemberRole,
  type ChatMessage,
  type ChatUserPrefs,
  type ConvMember,
  type ConversationWithDetails,
  useChatLayoutMobile,
} from '@/lib/chat'
import {
  erroChatGrupo,
  rpcApagarConversa,
  rpcAbrirConversaPessoal,
  rpcCriarGrupo,
  rpcRemoverMembro,
  rpcSetAdmin,
  rpcSetSilenciada,
  silenciadaAteDeOpcao,
  urlAssinadaFundo,
  type OpcaoSilencio,
  uploadFotoGrupo,
} from '@/lib/chat-grupos'
import { chatResult, erroChatAmigavel, logChatRls } from '@/lib/chat-rls'
import { ConversaInfoPainel } from '@/components/chat/ConversaInfoPainel'
import { EmojiPicker } from '@/components/chat/EmojiPicker'
import { useMembroPerfil } from '@/components/equipe/MembroPerfilProvider'
import {
  iniciarPresencaConversa,
  setConversaAtivaAtual,
} from '@/lib/chat-presence'
import { FileDropZone } from '@/components/anexos/FileDropZone'
import { AttachmentChips } from '@/components/anexos/AttachmentChips'
import { ChatAttachmentBubble } from '@/components/anexos/ChatAttachmentBubble'
import { useFileAttachments } from '@/components/anexos/useFileAttachments'
import { ACCEPT_ATTR, type AnexoMeta } from '@/lib/anexos/types'
import { urlAssinadaAnexo } from '@/lib/anexos/upload'
import {
  ContactCard,
  type ContactCardAdminActions,
  type ContactCardMember,
} from '@/components/chat/ContactCard'
import { PersonAvatar } from '@/components/avatar/PersonAvatar'
import { resolverCorCargo } from '@/lib/role-color'
import { urlFotoPerfil } from '@/lib/selfie/upload'

type OfficeMemberUI = {
  id: string
  name: string
  cargo: string | null
  roleNome: string | null
  roleCor: string | null
  isOwner?: boolean
  logo_url: string | null
  email?: string | null
  display_name?: string | null
}

type FiltroLista = 'tudo' | 'nao_lidas' | 'grupos' | 'pessoais'
type ErroSupabase = { code?: string; message?: string } | null

/** Linha da lista lateral: conversa existente ou pessoa ainda sem DM. */
type ItemLista =
  | { key: string; kind: 'conv'; c: ConversationWithDetails }
  | { key: string; kind: 'pessoa'; m: OfficeMemberUI }

const AUTHOR_COLORS = ['#D4AF37', '#5B7C99', '#8B7355', '#6B8E9F', '#A67C52', '#4A6FA5', '#9A7B4F']

function traduzirErro(error: ErroSupabase, fallback: string) {
  return erroChatAmigavel(error, fallback)
}

function erroEnvioMensagem(error: ErroSupabase) {
  logChatRls(error, 'chat_messages', 'insert')
  if (typeof console !== 'undefined' && error?.code !== '42501') {
    console.error('[chat] envio bloqueado', error?.code || '', error?.message || error)
  }
  return 'Não foi possível enviar. Tente novamente.'
}

/** Cores distintas por autor (estilo WhatsApp) — não usa cor do cargo. */
function corAutor(userId: string) {
  let h = 0
  for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) >>> 0
  return AUTHOR_COLORS[h % AUTHOR_COLORS.length]
}

function pareceNomeEscritorioLocal(nome: string | null | undefined, officeName: string | null | undefined) {
  const n = String(nome || '').trim().toLocaleLowerCase('pt-BR')
  const o = String(officeName || '').trim().toLocaleLowerCase('pt-BR')
  return !!n && !!o && n === o
}

/** Descarta sentinelas/genéricos — "Membro" não é nome real. */
function nomePessoaUtil(
  nome: string | null | undefined,
  officeName: string | null | undefined,
): string | null {
  const n = String(nome || '').trim()
  if (!n) return null
  if (n === 'Membro' || n === 'Sem nome' || n === 'Participante' || n === 'Você') return null
  if (n.includes('@')) return null
  if (pareceNomeEscritorioLocal(n, officeName)) return null
  return n
}

/** Canais de grupo/geral: uma letra (evita "G—" com travessões no nome). */
function iniciaisCanalChat(tipo: string, nome?: string | null): string | undefined {
  if (tipo !== 'general' && tipo !== 'group') return undefined
  const letra = String(nome || 'Geral').match(/[\p{L}\p{N}]/u)
  return letra ? letra[0]!.toLocaleUpperCase('pt-BR') : 'G'
}

function Avatar({
  nome,
  logo,
  size = 36,
  cor,
  roleCor,
  roleNome,
  isOwner,
  accentColor,
  showRoleDot = true,
  surfaceColor = '#14120C',
  initialsFallback,
}: {
  nome: string | null | undefined
  logo?: string | null
  size?: number
  /** Alias legado → roleCor */
  cor?: string | null
  roleCor?: string | null
  roleNome?: string | null
  isOwner?: boolean | null
  accentColor?: string | null
  showRoleDot?: boolean
  surfaceColor?: string
  initialsFallback?: string
}) {
  return (
    <PersonAvatar
      name={nome}
      src={logo}
      size={size}
      roleCor={roleCor ?? cor}
      roleNome={roleNome}
      isOwner={isOwner}
      accentColor={accentColor}
      showRoleDot={showRoleDot}
      surfaceColor={surfaceColor}
      initialsFallback={initialsFallback}
    />
  )
}

function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <span
      className="inline-flex items-center justify-center rounded-full text-[10px] font-bold flex-shrink-0"
      style={{
        minWidth: 20,
        height: 20,
        padding: '0 6px',
        background: '#D4AF37',
        color: '#1A1A1A',
        lineHeight: 1,
      }}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}

function IconBtn({
  children,
  onClick,
  label,
  muted,
}: {
  children: React.ReactNode
  onClick?: () => void
  label: string
  muted: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="inline-flex items-center justify-center w-9 h-9 rounded-full transition-colors hover:bg-black/5 dark:hover:bg-white/5"
      style={{ color: muted }}
    >
      {children}
    </button>
  )
}

export function ChatInternoApp() {
  const { user, ready: authReady } = useAuth()
  const {
    lawyer: profileLawyer,
    ready: profileReady,
    loading: profileLoading,
  } = useLawyerProfile()
  const { currentOffice, officeIds, accessible, refreshOffices } = useOfficeScope()
  const {
    progresso: progressoCadastro,
    atuarSemEscritorio,
    podeAtuarSemEscritorio,
    refresh: refreshCadastro,
  } = useCadastroIncompleto()
  const { openMemberProfile } = useMembroPerfil()
  const searchParams = useSearchParams()
  const router = useRouter()
  const paraId = searchParams.get('para')
  const conversaParam = searchParams.get('conversa')

  const supabase = useMemo(() => createClientComponentClient(), [])

  const [isLight, setIsLight] = useState(false)
  const [loading, setLoading] = useState(true)
  const [meId, setMeId] = useState<string | null>(null)
  const [meName, setMeName] = useState('')
  const [officeId, setOfficeId] = useState<string | null>(null)
  const [peerTypingName, setPeerTypingName] = useState<string | null>(null)
  const [team, setTeam] = useState<OfficeMemberUI[]>([])
  /** Só offices.owner_id do escritório atual é CEO/Dono no chat. */
  const [ownerIds, setOwnerIds] = useState<Set<string>>(() => new Set())
  const [conversas, setConversas] = useState<ConversationWithDetails[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [msgs, setMsgs] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<FiltroLista>('tudo')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [silencioMenuId, setSilencioMenuId] = useState<string | null>(null)
  const anexos = useFileAttachments()
  const [infoOpen, setInfoOpen] = useState(false)
  const [novaAberta, setNovaAberta] = useState(false)
  const [menuPlusAberto, setMenuPlusAberto] = useState(false)
  const [menuMaisAberto, setMenuMaisAberto] = useState(false)
  const [scopeOfficeIds, setScopeOfficeIds] = useState<string[]>([])
  const [buscaNaConversa, setBuscaNaConversa] = useState('')
  const [mostrarBuscaConversa, setMostrarBuscaConversa] = useState(false)
  const [atBottom, setAtBottom] = useState(true)
  const [novasAbaixo, setNovasAbaixo] = useState(0)
  const [mobileShowChat, setMobileShowChat] = useState(false)
  const [peerReads, setPeerReads] = useState<Record<string, string>>({})
  const [criandoGrupo, setCriandoGrupo] = useState(false)
  const [grupoStep, setGrupoStep] = useState<1 | 2>(1)
  const [grupoNome, setGrupoNome] = useState('')
  const [grupoDesc, setGrupoDesc] = useState('')
  const [grupoMembros, setGrupoMembros] = useState<string[]>([])
  const [grupoFotoFile, setGrupoFotoFile] = useState<File | null>(null)
  const [grupoFotoPreview, setGrupoFotoPreview] = useState<string | null>(null)
  const [criandoGrupoBusy, setCriandoGrupoBusy] = useState(false)
  const [erroGrupo, setErroGrupo] = useState<string | null>(null)
  const [buscaPrivada, setBuscaPrivada] = useState('')
  const [contatoAberto, setContatoAberto] = useState<ContactCardMember | null>(null)
  const [contatoAnchorEl, setContatoAnchorEl] = useState<HTMLElement | null>(null)
  const [ctxMenu, setCtxMenu] = useState<{ id: string; x: number; y: number } | null>(null)
  const [menuConversaAberto, setMenuConversaAberto] = useState(false)
  const [fundoResolvido, setFundoResolvido] = useState<string | null>(null)
  const [emojiAberto, setEmojiAberto] = useState(false)
  const grupoFotoRef = useRef<HTMLInputElement>(null)

  const { isMobile, composerSafePad } = useChatLayoutMobile()

  /** Matriz + filiais no mesmo grupo → canal "Geral — Todas as unidades" faz sentido. */
  const temMultiplasUnidades = useMemo(() => {
    const oid = currentOffice?.id
    if (!oid) return false
    const raiz = currentOffice.parent_office_id || oid
    return accessible.filter((o) => o.id === raiz || o.parent_office_id === raiz).length > 1
  }, [accessible, currentOffice?.id, currentOffice?.parent_office_id])

  const isCanalTodasUnidades = useCallback((c: { type?: string | null; name?: string | null }) => {
    const nome = String(c.name || '').toLocaleLowerCase('pt-BR')
    return c.type === 'group' && nome.includes('todas as unidades')
  }, [])

  /** Conversas visíveis na UI (sem apagar dados): esconde cross-unit se não há filiais. */
  const conversasVisiveis = useMemo(
    () =>
      temMultiplasUnidades
        ? conversas
        : conversas.filter((c) => !isCanalTodasUnidades(c)),
    [conversas, temMultiplasUnidades, isCanalTodasUnidades],
  )

  useEffect(() => {
    if (!activeId) return
    if (conversasVisiveis.some((c) => c.id === activeId)) return
    if (!conversas.some((c) => c.id === activeId && isCanalTodasUnidades(c))) return
    const geral = conversasVisiveis.find((c) => c.type === 'general')
    setActiveId(geral?.id || conversasVisiveis[0]?.id || null)
  }, [activeId, conversas, conversasVisiveis, isCanalTodasUnidades])

  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const meIdRef = useRef<string | null>(null)
  const activeIdRef = useRef<string | null>(null)
  const atBottomRef = useRef(true)
  const conversasRef = useRef<ConversationWithDetails[]>([])
  const teamRef = useRef<OfficeMemberUI[]>([])
  const officeIdRef = useRef<string | null>(null)
  const onNovaMsgRef = useRef<(msg: ChatMessage) => void>(() => {})
  const paraProcessado = useRef<string | null>(null)
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const typingStopRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastTypingSentRef = useRef(0)
  /** Evita upserts repetidos de chat_reads (só grava se conversa muda ou msg nova). */
  const lastReadWriteRef = useRef<{ conversationId: string; lastReadAt: string } | null>(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [loadTimedOut, setLoadTimedOut] = useState(false)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const obs = new MutationObserver(check)
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])

  useEffect(() => {
    activeIdRef.current = activeId
  }, [activeId])

  useEffect(() => {
    atBottomRef.current = atBottom
  }, [atBottom])

  useEffect(() => {
    conversasRef.current = conversas
  }, [conversas])

  useEffect(() => {
    teamRef.current = team
  }, [team])

  useEffect(() => {
    officeIdRef.current = officeId
  }, [officeId])

  const text = isLight ? '#1E1E1E' : '#F5F5F5'
  const muted = isLight ? '#6B6B6B' : '#9A9A9A'
  const border = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)'
  const surface = isLight ? '#FFFFFF' : '#111111'
  const surfaceAlt = isLight ? '#F4F2EC' : '#0C0C0C'
  const listHover = isLight ? 'rgba(212,175,55,0.08)' : 'rgba(212,175,55,0.07)'
  const listActive = isLight ? 'rgba(212,175,55,0.16)' : 'rgba(212,175,55,0.14)'
  const panelBg = isLight ? '#F7F5F0' : '#0A0A0A'
  const myBubble = isLight ? '#F5E6B8' : '#3D3420'
  const otherBubble = isLight ? '#FFFFFF' : '#1C1C1C'
  const chatPattern = isLight
    ? 'radial-gradient(circle at 12px 12px, rgba(26,45,68,0.045) 1px, transparent 1px)'
    : 'radial-gradient(circle at 12px 12px, rgba(212,175,55,0.045) 1px, transparent 1px)'

  const cargoDe = useCallback(
    (userId: string, fallback?: string | null) => {
      const t = team.find((x) => x.id === userId)
      // Só owner_id do escritório (não role='dono' legado / cargo com nome CEO)
      return (
        cargoExibicaoMembro({
          roleNome: t?.roleNome,
          membershipRole: t?.cargo,
          legacyRole: fallback,
          isDono: ownerIds.has(userId),
        }) || fallback || ''
      )
    },
    [team, ownerIds]
  )

  const carregarMembrosConv = useCallback(
    async (convIds: string[], teamMap: Map<string, OfficeMemberUI>) => {
      if (convIds.length === 0) return new Map<string, ConvMember[]>()
      let data:
        | { conversation_id: string; user_id: string; role?: string | null; joined_at?: string | null }[]
        | null = null
      {
        const res = await supabase
          .from('chat_conversation_members')
          .select('conversation_id, user_id, role, joined_at')
          .in('conversation_id', convIds)
        if (res.error) {
          const fallback = await supabase
            .from('chat_conversation_members')
            .select('conversation_id, user_id')
            .in('conversation_id', convIds)
          data = (fallback.data || []) as {
            conversation_id: string
            user_id: string
          }[]
        } else {
          data = (res.data || []) as {
            conversation_id: string
            user_id: string
            role?: string | null
            joined_at?: string | null
          }[]
        }
      }

      const missingIds = Array.from(
        new Set(
          (data || [])
            .map((r) => r.user_id as string)
            .filter((id) => id && !teamMap.has(id))
        )
      )
      if (missingIds.length > 0) {
        const [{ data: laws }, { data: memRows }] = await Promise.all([
          supabase
            .from('lawyers')
            .select('id, name, email, logo_url, selfie_url, office_name, office_role')
            .in('id', missingIds),
          supabase
            .from('office_members')
            .select('lawyer_id, display_name')
            .in('lawyer_id', missingIds),
        ])
        const displayByLawyer = new Map<string, string | null>()
        for (const row of memRows || []) {
          const lid = row.lawyer_id as string
          const dn = (row.display_name as string | null) || null
          if (dn && !displayByLawyer.get(lid)) displayByLawyer.set(lid, dn)
        }
        for (const l of laws || []) {
          const lid = l.id as string
          const isDono = ownerIds.has(lid)
          const displayName = displayByLawyer.get(lid) || null
          const officeNome = (l.office_name as string | null) || currentOffice?.nome || null
          const nome = nomeExibicao({
            display_name: displayName,
            name: l.name && l.name !== 'Membro' ? l.name : null,
            email: l.email,
            office_name: officeNome,
          })
          const nomeTeam =
            nomePessoaUtil(nome, officeNome) ||
            nomePessoaUtil(displayName, officeNome) ||
            nomePessoaUtil(l.name as string | null, officeNome) ||
            'Membro'
          teamMap.set(lid, {
            id: lid,
            name: nomeTeam,
            cargo: isDono ? 'dono' : (l.office_role as string) || null,
            roleNome:
              cargoExibicaoMembro({
                membershipRole: l.office_role as string,
                isDono,
              }) || null,
            roleCor: null,
            logo_url: urlFotoPerfil(
              l.selfie_url as string | null,
              l.logo_url as string | null,
            ),
            email: (l.email as string) || null,
            display_name: displayName,
          })
        }
      }

      const map = new Map<string, ConvMember[]>()
      for (const row of data || []) {
        const uid = row.user_id as string
        const t = teamMap.get(uid)
        const list = map.get(row.conversation_id as string) || []
        list.push({
          user_id: uid,
          name: t?.name || null,
          cargo:
            cargoExibicaoMembro({
              roleNome: t?.roleNome,
              membershipRole: t?.cargo,
              isDono: ownerIds.has(uid),
            }) || null,
          logo_url: t?.logo_url || null,
          role: ((row.role as ChatMemberRole | null) || 'member') as ChatMemberRole,
          joined_at: (row.joined_at as string | null) || null,
        })
        map.set(row.conversation_id as string, list)
      }
      return map
    },
    [supabase, ownerIds, currentOffice?.nome]
  )

  const recarregarConversas = useCallback(
    async (userId: string, oid: string, teamList: OfficeMemberUI[]) => {
      const teamMap = new Map(teamList.map((t) => [t.id, t]))
      const { data: convs, error } = await supabase
        .from('chat_conversations')
        .select(
          'id, office_id, type, name, description, photo_url, fundo_url, fechado, created_by, created_at, updated_at, last_message_content, last_message_sender, last_message_at'
        )
        .eq('office_id', oid)
        .order('updated_at', { ascending: false })
        .limit(100)
      chatResult({ data: convs, error }, 'chat_conversations', 'select')

      if (error) {
        setErro(traduzirErro(error, 'Não foi possível carregar as conversas.'))
        return [] as ConversationWithDetails[]
      }

      const lista = (convs || []) as unknown as ChatConversation[]
      const ids = lista.map((c) => c.id)
      const prefsPromise = ids.length
        ? supabase
            .from('chat_user_prefs')
            .select('conversation_id, user_id, hidden_at, muted, silenciada_ate, oculta_em')
            .eq('user_id', userId)
            .in('conversation_id', ids)
            .then(async (res) => {
              if (!res.error) return res
              // Colunas novas ainda não aplicadas: fallback legado
              return supabase
                .from('chat_user_prefs')
                .select('conversation_id, user_id, hidden_at, muted')
                .eq('user_id', userId)
                .in('conversation_id', ids)
            })
        : Promise.resolve({ data: [] as ChatUserPrefs[], error: null })

      // Path crítico: membros + prefs. Unread RPC fica fora (não bloqueia a lista).
      const [membersMap, prefsRes] = await Promise.all([
        carregarMembrosConv(ids, teamMap),
        prefsPromise,
      ])

      // Se a migration de prefs ainda não foi aplicada, segue sem hide/mute
      if (prefsRes && 'error' in prefsRes && prefsRes.error) {
        // ignora PGRST205/42P01
      }

      // Incorpora membros descobertos nas conversas à equipe local (lista pessoais)
      if (teamMap.size > teamList.length) {
        const merged = Array.from(teamMap.values())
        setTeam(merged)
      }

      const prefsMap = new Map<string, ChatUserPrefs>()
      if (!('error' in prefsRes && prefsRes.error)) {
        for (const row of (prefsRes.data || []) as ChatUserPrefs[]) {
          prefsMap.set(row.conversation_id, row)
        }
      }

      const detalhadas: ConversationWithDetails[] = lista
        .map((c) => {
          const members = membersMap.get(c.id) || []
          const pref = prefsMap.get(c.id)
          const silenciadaAte = pref?.silenciada_ate || null
          const oculta = pref?.oculta_em || pref?.hidden_at || null
          const muted = conversaEstaSilenciada(pref)
          return {
            ...c,
            members,
            unreadCount: 0,
            muted,
            silenciada_ate: silenciadaAte,
            hidden_at: oculta,
            oculta_em: oculta,
          }
        })
        .filter((c) => c.members.some((m) => m.user_id === userId) || c.type === 'general')
        .filter((c) => conversaVisivelParaMim(c))

      // Ordem estilo WhatsApp: mensagem mais recente no topo (Geral entra no fluxo)
      detalhadas.sort((a, b) => {
        const ta = a.last_message_at || a.updated_at
        const tb = b.last_message_at || b.updated_at
        return tb.localeCompare(ta)
      })

      setConversas(detalhadas)

      // Contadores de não lidas: patch assíncrono (realtime/badge já cobrem updates)
      void supabase.rpc('chat_unread_per_conv').then((unreadRows) => {
        if (unreadRows.error) return
        const unreadMap = new Map<string, number>()
        for (const row of (unreadRows.data || []) as {
          conversation_id: string
          unread_count: number
        }[]) {
          unreadMap.set(row.conversation_id, Number(row.unread_count) || 0)
        }
        if (unreadMap.size === 0) return
        setConversas((prev) =>
          prev.map((c) => ({
            ...c,
            unreadCount: unreadMap.get(c.id) ?? c.unreadCount,
          }))
        )
      })

      return detalhadas
    },
    [supabase, carregarMembrosConv]
  )

  const marcarLida = useCallback(
    async (conversationId: string, userId: string, lastMessageAt?: string | null) => {
      const agora = new Date().toISOString()
      // Cobre a última mensagem mesmo com leve skew de relógio servidor/cliente
      const last_read_at =
        lastMessageAt && lastMessageAt > agora ? lastMessageAt : agora

      const prev = lastReadWriteRef.current
      // Só grava quando a conversa muda OU chega mensagem nova (timestamp maior)
      if (
        prev &&
        prev.conversationId === conversationId &&
        (!lastMessageAt || prev.lastReadAt >= lastMessageAt)
      ) {
        return
      }
      // Reserva o slot antes do await para deduplicar chamadas concorrentes
      lastReadWriteRef.current = { conversationId, lastReadAt: last_read_at }

      // Status ✓/✓✓ via chat_reads do próprio usuário — nunca UPDATE em chat_messages
      const result = chatResult(
        await supabase.from('chat_reads').upsert(
          {
            conversation_id: conversationId,
            user_id: userId,
            last_read_at,
          },
          { onConflict: 'conversation_id,user_id' }
        ),
        'chat_reads',
        'upsert'
      )
      if (result.error) {
        console.error('[chat] falha ao gravar chat_reads', result.error)
        // Permite retry na próxima tentativa
        if (
          lastReadWriteRef.current?.conversationId === conversationId &&
          lastReadWriteRef.current.lastReadAt === last_read_at
        ) {
          lastReadWriteRef.current = prev
        }
        return
      }
      setConversas((prevConvs) =>
        prevConvs.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c))
      )
      const oid = officeIdRef.current
      if (oid) {
        void emitChatOfficeBroadcast(oid, ChatBcEvent.LEITURA, {
          conversation_id: conversationId,
          user_id: userId,
          last_read_at,
        })
      }
      const { emitirChatUnreadRefresh } = await import('@/lib/chat-unread-events')
      emitirChatUnreadRefresh()
    },
    [supabase]
  )

  const carregarLeituras = useCallback(
    async (conversationId: string) => {
      const { data, error } = await supabase
        .from('chat_reads')
        .select('user_id, last_read_at')
        .eq('conversation_id', conversationId)
      chatResult({ data, error }, 'chat_reads', 'select')
      const map: Record<string, string> = {}
      for (const row of data || []) {
        map[row.user_id as string] = row.last_read_at as string
      }
      setPeerReads(map)
    },
    [supabase]
  )

  const carregarMensagens = useCallback(
    async (conversationId: string, ocultaEm?: string | null) => {
      const { data, error } = await supabase
        .from('chat_messages')
        .select(
          'id, conversation_id, sender_id, sender_name, content, created_at, message_type, attachments, editado_em, apagada_em'
        )
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false })
        .limit(50)
      chatResult({ data, error }, 'chat_messages', 'select')
      if (error) {
        setErro(traduzirErro(error, 'Não foi possível carregar as mensagens.'))
        return
      }
      let lista = ((data as unknown as ChatMessage[]) || []).slice().reverse()
      if (ocultaEm) {
        lista = lista.filter((m) => m.created_at > ocultaEm)
      }
      for (const m of lista) {
        if (!m.attachments?.length) continue
        for (const a of m.attachments) {
          if (a.path && !a.url) {
            a.url = await urlAssinadaAnexo(supabase, a.path)
          }
        }
      }
      setMsgs(lista)
      setNovasAbaixo(0)
    },
    [supabase]
  )

  const abrirOuCriarPrivada = useCallback(
    async (outroId: string, userId: string, oid: string, teamList: OfficeMemberUI[]) => {
      if (outroId === userId) return null

      const atuais = await recarregarConversas(userId, oid, teamList)
      const existente = atuais.find(
        (c) =>
          c.type === 'private' &&
          c.members.some((m) => m.user_id === outroId) &&
          c.members.some((m) => m.user_id === userId)
      )
      if (existente) {
        setActiveId(existente.id)
        setMobileShowChat(true)
        setInfoOpen(false)
        return existente.id
      }

      // Só via RPC SECURITY DEFINER (insert ... returning falha na policy SELECT)
      const { id, error } = await rpcAbrirConversaPessoal(supabase, outroId)
      if (error || !id) {
        setErro(traduzirErro(error, 'Não foi possível abrir a conversa pessoal.'))
        return null
      }

      // Após criar, SELECT já passa (usuário é membro)
      const buscada = await supabase
        .from('chat_conversations')
        .select('*')
        .eq('id', id)
        .maybeSingle()
      chatResult(buscada, 'chat_conversations', 'select')

      await recarregarConversas(userId, oid, teamList)
      void emitChatOfficeBroadcast(oid, ChatBcEvent.CONV_REFRESH, { conversation_id: id })
      setActiveId(id)
      setMobileShowChat(true)
      setInfoOpen(false)
      return id
    },
    [supabase, recarregarConversas]
  )

  const resetWizardGrupo = useCallback(() => {
    setGrupoStep(1)
    setGrupoNome('')
    setGrupoDesc('')
    setGrupoMembros([])
    setGrupoFotoFile(null)
    if (grupoFotoPreview) URL.revokeObjectURL(grupoFotoPreview)
    setGrupoFotoPreview(null)
    setErroGrupo(null)
    setCriandoGrupoBusy(false)
  }, [grupoFotoPreview])

  const criarGrupo = useCallback(async () => {
    if (!meId || !officeId) return
    const nome = grupoNome.trim()
    if (grupoMembros.length === 0) {
      setErroGrupo('Selecione ao menos um participante.')
      setGrupoStep(1)
      return
    }
    if (!nome) {
      setErroGrupo('Informe o nome do grupo.')
      setGrupoStep(2)
      return
    }
    setErroGrupo(null)
    setCriandoGrupoBusy(true)
    try {
      let photoUrl: string | null = null
      if (grupoFotoFile) {
        photoUrl = await uploadFotoGrupo(supabase, officeId, grupoFotoFile)
      }
      const { id, error } = await rpcCriarGrupo(supabase, {
        officeId,
        name: nome,
        memberIds: grupoMembros,
        photoUrl,
        description: grupoDesc.trim() || null,
      })
      if (error || !id) {
        setErroGrupo(erroChatGrupo(error, 'Não foi possível criar o grupo.'))
        return
      }
      // Após criar via RPC, SELECT já passa (criador é admin/membro)
      chatResult(
        await supabase.from('chat_conversations').select('*').eq('id', id).maybeSingle(),
        'chat_conversations',
        'select'
      )
      await recarregarConversas(meId, officeId, team)
      void emitChatOfficeBroadcast(officeId, ChatBcEvent.CONV_REFRESH, { conversation_id: id })
      setActiveId(id)
      setMobileShowChat(true)
      resetWizardGrupo()
      setCriandoGrupo(false)
      setBuscaPrivada('')
      setNovaAberta(false)
    } catch (e) {
      setErroGrupo(e instanceof Error ? e.message : 'Não foi possível criar o grupo.')
    } finally {
      setCriandoGrupoBusy(false)
    }
  }, [
    meId,
    officeId,
    grupoNome,
    grupoDesc,
    grupoMembros,
    grupoFotoFile,
    supabase,
    recarregarConversas,
    team,
    resetWizardGrupo,
  ])

  const apagarConversaLocal = useCallback(
    async (conversationId: string) => {
      if (!meId || !officeId) return
      if (
        !confirm('Apagar esta conversa só para você? As outras pessoas continuam vendo.')
      )
        return
      const { error } = await rpcApagarConversa(supabase, conversationId, meId)
      if (error) {
        setErro(erroChatGrupo(error, 'Não foi possível apagar a conversa.'))
        return
      }
      setCtxMenu(null)
      setSilencioMenuId(null)
      setMenuConversaAberto(false)
      if (activeIdRef.current === conversationId) {
        setActiveId(null)
        setInfoOpen(false)
        setMobileShowChat(false)
        setMsgs([])
      }
      await recarregarConversas(meId, officeId, team)
    },
    [meId, officeId, supabase, recarregarConversas, team]
  )

  const silenciarConversaLocal = useCallback(
    async (conversationId: string, opcao: OpcaoSilencio) => {
      if (!meId || !officeId) return
      const ate = silenciadaAteDeOpcao(opcao)
      const { error } = await rpcSetSilenciada(supabase, conversationId, ate, meId)
      if (error) {
        setErro(
          erroChatGrupo(
            error,
            opcao === 'reativar'
              ? 'Não foi possível reativar o som.'
              : 'Não foi possível silenciar a conversa.'
          )
        )
        return
      }
      setCtxMenu(null)
      setSilencioMenuId(null)
      setMenuConversaAberto(false)
      setConversas((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                muted: Boolean(ate),
                silenciada_ate: ate,
              }
            : c
        )
      )
      await recarregarConversas(meId, officeId, team)
    },
    [meId, officeId, supabase, recarregarConversas, team]
  )

  // Timeout do spinner inicial: libera UI com erro + "Tentar de novo"
  useEffect(() => {
    if (!loading) return
    setLoadTimedOut(false)
    const t = window.setTimeout(() => {
      setLoadTimedOut(true)
      setLoading(false)
      setErro('Não foi possível carregar as conversas a tempo. Tente de novo.')
    }, 10_000)
    return () => window.clearTimeout(t)
  }, [loading, loadAttempt])

  // Bootstrap — usa useAuth/useLawyerProfile (sem auth.getUser)
  useEffect(() => {
    let cancelado = false
    async function init() {
      if (!authReady) return
      // Espera o provider de perfil; se ausente (ready=false, loading=false), segue sem ele.
      if (profileLoading) return
      setLoading(true)
      setLoadTimedOut(false)
      setErro(null)
      if (!user) {
        if (cancelado) return
        setErro('Sua sessão expirou. Entre novamente.')
        setLoading(false)
        return
      }

      const lawyer = profileLawyer

      // Escritório "de chat": o atual + officeIds do escopo + sub-escritórios
      let scopeIds =
        officeIds.length > 0
          ? [...officeIds]
          : currentOffice?.id
            ? [currentOffice.id]
            : lawyer?.office_id
              ? [lawyer.office_id as string]
              : []

      if (scopeIds.length === 0) {
        setMeId(user.id)
        meIdRef.current = user.id
        setScopeOfficeIds([])
        setLoading(false)
        return
      }

      // Filiais + offices + equipe em paralelo (evita cascata sequencial / queries duplicadas)
      scopeIds = await officeIdsComFiliais(supabase, scopeIds)

      const oid: string =
        currentOffice?.id || scopeIds[0] || (lawyer?.office_id as string | undefined) || ''
      if (!oid) {
        setMeId(user.id)
        meIdRef.current = user.id
        setLoading(false)
        return
      }

      const [officesScope, membros] = await Promise.all([
        supabase.from('offices').select('id, nome, owner_id').in('id', scopeIds),
        carregarMembrosEscritorio(supabase, user.id, scopeIds),
      ])
      if (cancelado) return

      const byOffice = new Map<string, string>()
      for (const o of officesScope.data || []) {
        if (o?.id && o?.owner_id) byOffice.set(o.id as string, o.owner_id as string)
      }
      // Fonte da verdade: apenas owner_id do escritório atual (não role/cargo legado)
      const currentOwner = byOffice.get(oid) || null
      const owners = new Set<string>()
      if (currentOwner) owners.add(currentOwner)
      setOwnerIds(owners)

      const officeNomeExibicao = currentOffice?.nome || lawyer?.office_name || null
      const meta = user.user_metadata || {}
      const meuFullName =
        (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
        (typeof meta.name === 'string' && meta.name.trim()) ||
        null

      // carregarMembrosEscritorio já traz roles/membership/selfie — sem 2ª passagem
      const teamList: OfficeMemberUI[] = membros.map((m) => {
        const isDono = currentOwner !== null && currentOwner === m.id
        const membershipRole = m.office_role
        const roleNome = cargoExibicaoMembro({
          roleNome: m.role_nome,
          membershipRole,
          isDono,
        })
        const nomeReal = nomeExibicao({
          display_name: m.display_name,
          // m.name já pode ser o sentinel "Membro" de nomeExibicao na equipe
          name: m.name && m.name !== 'Membro' ? m.name : null,
          email: m.email,
          office_name: officeNomeExibicao,
          full_name: m.id === user.id ? meuFullName : null,
        })
        // Nunca persistir sentinel "Membro" como name no team (rótulo só no fallback da UI)
        const nomeTeam =
          nomeReal && nomeReal !== 'Membro' && nomeReal !== 'Sem nome' ? nomeReal : null
        return {
          id: m.id,
          name: nomeTeam || nomePessoaUtil(m.display_name, officeNomeExibicao) || 'Membro',
          cargo: isDono
            ? 'dono'
            : membershipRole === 'dono'
              ? 'advogado'
              : membershipRole || null,
          roleNome: roleNome || null,
          roleCor: resolverCorCargo({
            isOwner: isDono,
            roleCor: m.role_cor || null,
          }),
          isOwner: isDono,
          logo_url: urlFotoPerfil(m.selfie_url, null),
          email: m.email || null,
          display_name: m.display_name || null,
        }
      })

      const eu = teamList.find((t) => t.id === user.id)
      const meuNomeBruto =
        nomePessoaUtil(eu?.name, officeNomeExibicao) ||
        nomePessoaUtil(eu?.display_name, officeNomeExibicao) ||
        nomePessoaUtil(lawyer?.name, lawyer?.office_name) ||
        nomePessoaUtil(meuFullName, officeNomeExibicao) ||
        null
      const meuNome = meuNomeBruto || 'Você'

      setMeId(user.id)
      meIdRef.current = user.id
      setMeName(meuNome)
      setOfficeId(oid)
      setScopeOfficeIds(scopeIds)
      setTeam(teamList)

      // Lista de conversas: libera o spinner assim que chegar (não espera unread RPC)
      const lista = await recarregarConversas(user.id, oid, teamList)
      if (cancelado) return

      if (!activeIdRef.current) {
        // Desktop: pode pré-selecionar geral; mobile fica sem seleção
        const isDesktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches
        if (isDesktop) {
          const geral = lista.find((c) => c.type === 'general')
          setActiveId(geral?.id || lista[0]?.id || null)
        }
      }
      setErro(null)
      setLoadTimedOut(false)
      setLoading(false)
    }

    void init()
    return () => {
      cancelado = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    authReady,
    profileReady,
    profileLoading,
    user?.id,
    profileLawyer?.id,
    profileLawyer?.office_id,
    currentOffice?.id,
    officeIds.join(','),
    loadAttempt,
  ])

  useEffect(() => {
    if (!paraId || !meId || !officeId || loading) return
    if (paraProcessado.current === paraId) return
    paraProcessado.current = paraId
    void (async () => {
      await abrirOuCriarPrivada(paraId, meId, officeId, team)
      router.replace('/chat', { scroll: false })
    })()
  }, [paraId, meId, officeId, loading, team, abrirOuCriarPrivada, router])

  useEffect(() => {
    if (!conversaParam || loading) return
    if (!conversas.some((c) => c.id === conversaParam)) return
    setActiveId(conversaParam)
    setMobileShowChat(true)
    router.replace('/chat', { scroll: false })
  }, [conversaParam, conversas, loading, router])

  useEffect(() => {
    if (!activeId || !meId) return
    // Usa refs de conversas/funções para não re-disparar ao recriar callbacks/objetos
    const conv = conversasRef.current.find((c) => c.id === activeId)
    void carregarMensagens(activeId, ocultaEmDe(conv))
    void carregarLeituras(activeId)
    void marcarLida(activeId, meId, conv?.last_message_at)
    void import('@/lib/chat-unread-counter').then(({ onChatConversationOpened }) => {
      onChatConversationOpened(conv?.unreadCount ?? 0)
    })
    void supabase.rpc('notifications_mark_chat_read', {
      p_conversation_id: activeId,
    }).then(() => {
      void import('@/lib/chat-unread-events').then(({ emitirChatUnreadRefresh }) => {
        emitirChatUnreadRefresh()
      })
    })
    setConversaAtivaAtual(activeId)
    setNovasAbaixo(0)
    const stop = iniciarPresencaConversa(supabase, meId, activeId)

    function onVisibility() {
      if (document.visibilityState !== 'visible') return
      if (!activeIdRef.current || !meIdRef.current) return
      const c = conversasRef.current.find((x) => x.id === activeIdRef.current)
      void marcarLida(activeIdRef.current, meIdRef.current, c?.last_message_at)
      // notifications_mark_chat_read só se ainda houver unread local a zerar
      if ((c?.unreadCount ?? 0) > 0) {
        void supabase.rpc('notifications_mark_chat_read', {
          p_conversation_id: activeIdRef.current,
        })
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      stop()
      setConversaAtivaAtual(null)
      document.removeEventListener('visibilitychange', onVisibility)
    }
    // Só recarrega ao trocar conversa/usuário — marcarLida/carregadores estáveis via closure + refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, meId])

  useEffect(() => {
    let cancelado = false
    const conv = conversas.find((c) => c.id === activeId)
    const raw = conv?.fundo_url || null
    if (!raw) {
      setFundoResolvido(null)
      return
    }
    void urlAssinadaFundo(supabase, raw).then((url) => {
      if (!cancelado) setFundoResolvido(url)
    })
    return () => {
      cancelado = true
    }
  }, [activeId, conversas, supabase])

  useEffect(() => {
    onNovaMsgRef.current = (msg: ChatMessage) => {
      const isSystem = isMensagemSistema(msg)
      const oid = officeIdRef.current
      // Unread local: só em lib/chat-unread-realtime (evita double-count)

      setConversas((prev) => {
        if (!prev.some((c) => c.id === msg.conversation_id) && meIdRef.current && oid) {
          void recarregarConversas(meIdRef.current, oid, teamRef.current)
        }
        return prev
      })
      if (msg.conversation_id === activeIdRef.current) {
        setMsgs((prev) => {
          const conv = conversasRef.current.find((c) => c.id === msg.conversation_id)
          const oculta = ocultaEmDe(conv)
          if (oculta && msg.created_at <= oculta) return prev
          return mesclarMensagens(prev, [msg])
        })
        if (!isSystem && msg.sender_id !== meIdRef.current && meIdRef.current) {
          const abaVisivel =
            typeof document === 'undefined' || document.visibilityState === 'visible'
          if (abaVisivel) {
            void marcarLida(msg.conversation_id, meIdRef.current, msg.created_at)
            if (!atBottomRef.current) setNovasAbaixo((n) => n + 1)
          } else if (!atBottomRef.current) {
            setNovasAbaixo((n) => n + 1)
          }
        }
      } else if (!isSystem && msg.sender_id !== meIdRef.current) {
        setConversas((prev) =>
          prev.map((c) => {
            if (c.id !== msg.conversation_id) return c
            return {
              ...c,
              unreadCount: c.unreadCount + 1,
              last_message_content: msg.content,
              last_message_sender: msg.sender_name,
              last_message_at: msg.created_at,
              updated_at: msg.created_at,
            }
          }),
        )
      }
      setConversas((prev) =>
        prev
          .map((c) =>
            c.id === msg.conversation_id
              ? {
                  ...c,
                  last_message_content: msg.content,
                  last_message_sender: msg.sender_name,
                  last_message_at: msg.created_at,
                  updated_at: msg.created_at,
                }
              : c,
          )
          .sort((a, b) =>
            (b.last_message_at || b.updated_at).localeCompare(a.last_message_at || a.updated_at),
          ),
      )
    }
  }, [marcarLida, recarregarConversas])

  const recarregarTeamEscopo = useCallback(async () => {
    if (!meId || scopeOfficeIds.length === 0) return
    const membros = await carregarMembrosEscritorio(supabase, meId, scopeOfficeIds)
    const ids = membros.map((m) => m.id)
    const { data: logos } = ids.length
      ? await supabase
          .from('lawyers')
          .select('id, logo_url, selfie_url, email, name')
          .in('id', ids)
      : {
          data: [] as {
            id: string
            logo_url: string | null
            selfie_url: string | null
            email: string | null
            name: string | null
          }[],
        }
    const logoById = new Map((logos || []).map((l) => [l.id as string, l]))
    const officeNomeExibicao = currentOffice?.nome || null
    const teamList: OfficeMemberUI[] = membros.map((m) => {
      const extra = logoById.get(m.id)
      return {
        id: m.id,
        name: nomeExibicao({
          display_name: m.display_name,
          name: extra?.name || m.name,
          email: extra?.email,
          office_name: officeNomeExibicao,
        }),
        cargo: m.office_role || null,
        roleNome: m.role_nome || null,
        roleCor: m.role_cor || null,
        logo_url: urlFotoPerfil(extra?.selfie_url, extra?.logo_url),
        email: extra?.email || null,
        display_name: m.display_name || null,
      }
    })
    setTeam(teamList)
  }, [meId, scopeOfficeIds, supabase, currentOffice?.nome])

  const recarregarTeamRef = useRef(recarregarTeamEscopo)
  recarregarTeamRef.current = recarregarTeamEscopo

  useChannel(
    meId && officeId ? chatOfficeChannelName(officeId) : null,
    (channel) =>
      channel
        .on('broadcast', { event: ChatBcEvent.NOVA_MSG }, ({ payload }) => {
          const p = payload as ChatBcNovaMsgPayload
          const msg = p?.msg as unknown as ChatMessage | undefined
          if (msg?.conversation_id) onNovaMsgRef.current(msg)
        })
        .on('broadcast', { event: ChatBcEvent.DIGITANDO }, ({ payload }) => {
          const p = payload as ChatBcDigitandoPayload
          if (!p?.conversation_id || p.user_id === meIdRef.current) return
          if (p.conversation_id !== activeIdRef.current) return
          if (p.typing) {
            setPeerTypingName(p.name?.trim() || 'Alguém')
            if (typingStopRef.current) clearTimeout(typingStopRef.current)
            typingStopRef.current = setTimeout(() => setPeerTypingName(null), 3000)
          } else {
            setPeerTypingName(null)
          }
        })
        .on('broadcast', { event: ChatBcEvent.LEITURA }, ({ payload }) => {
          const p = payload as ChatBcLeituraPayload
          if (
            p?.conversation_id === activeIdRef.current &&
            p.user_id &&
            p.last_read_at
          ) {
            setPeerReads((prev) => ({ ...prev, [p.user_id]: p.last_read_at }))
          }
        })
        .on('broadcast', { event: ChatBcEvent.CONV_REFRESH }, () => {
          const oid = officeIdRef.current
          if (meIdRef.current && oid) {
            void recarregarConversas(meIdRef.current, oid, teamRef.current)
          }
        })
        .on('broadcast', { event: ChatBcEvent.EQUIPE_REFRESH }, () => {
          void recarregarTeamRef.current()
        }),
    Boolean(meId && officeId),
  )

  function emitirDigitando(typing: boolean) {
    const oid = officeIdRef.current
    const cid = activeIdRef.current
    const uid = meIdRef.current
    if (!oid || !cid || !uid) return
    const now = Date.now()
    if (typing && now - lastTypingSentRef.current < 1200) return
    lastTypingSentRef.current = now
    void emitChatDigitando(oid, {
      conversation_id: cid,
      user_id: uid,
      name: meName || null,
      typing,
    })
  }

  function onInputChange(value: string) {
    setInput(value)
    if (!value.trim()) {
      emitirDigitando(false)
      return
    }
    emitirDigitando(true)
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current)
    typingTimerRef.current = setTimeout(() => emitirDigitando(false), 2500)
  }

  function inserirEmoji(emoji: string) {
    const ta = inputRef.current
    const start = ta?.selectionStart ?? input.length
    const end = ta?.selectionEnd ?? input.length
    const next = `${input.slice(0, start)}${emoji}${input.slice(end)}`
    onInputChange(next)
    requestAnimationFrame(() => {
      const el = inputRef.current
      if (!el) return
      const pos = start + emoji.length
      el.focus()
      el.setSelectionRange(pos, pos)
    })
  }

  const scopeOfficeKey = scopeOfficeIds.join(',')

  useEffect(() => {
    if (!meId || scopeOfficeIds.length === 0) return
    void recarregarTeamEscopo()
    let lastSync = Date.now()
    const onVis = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastSync < 60_000) return
      lastSync = Date.now()
      void recarregarTeamEscopo()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [meId, scopeOfficeKey, recarregarTeamEscopo, scopeOfficeIds.length])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onScroll = () => {
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80
      setAtBottom(nearBottom)
      if (nearBottom) {
        setNovasAbaixo(0)
        // marcarLida só avança se houver msg nova (guard na ref) — sem loop no scroll
        if (activeIdRef.current && meIdRef.current) {
          const c = conversasRef.current.find((x) => x.id === activeIdRef.current)
          void marcarLida(activeIdRef.current, meIdRef.current, c?.last_message_at)
        }
      }
    }
    // Não chama marcarLida no mount: o efeito de activeId já marca como lida
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    setAtBottom(nearBottom)
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [activeId, loading, marcarLida])

  useEffect(() => {
    const el = scrollRef.current
    if (el && atBottom) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [msgs, atBottom])

  useEffect(() => {
    const ta = inputRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = `${Math.min(ta.scrollHeight, 120)}px`
  }, [input])

  useEffect(() => {
    setEmojiAberto(false)
  }, [activeId])

  async function enviar(e?: React.FormEvent) {
    e?.preventDefault()
    const texto = input.trim()
    const temAnexos = anexos.pending.length > 0
    if ((!texto && !temAnexos) || enviando || !meId || !activeId) return
    emitirDigitando(false)
    if (!officeId && temAnexos) {
      setErro('Complete seu cadastro para enviar anexos.')
      return
    }
    setEmojiAberto(false)
    setEnviando(true)
    setErro(null)
    setInput('')

    let attachments: AnexoMeta[] = []
    try {
      if (temAnexos && officeId) {
        const up = await anexos.uploadAll({
          supabase,
          officeId,
          contexto: 'chat',
          refId: activeId,
        })
        attachments = up.uploaded
        if (up.falhas.length) {
          setErro(
            `Alguns anexos ficaram de fora: ${up.falhas.map((f) => f.name).join(', ')}`,
          )
        }
      }
    } catch (err) {
      setEnviando(false)
      setErro(err instanceof Error ? err.message : 'Falha no upload dos anexos.')
      setInput((prev) => prev || texto)
      return
    }

    const content =
      texto ||
      (attachments.length
        ? `📎 ${attachments.map((a) => a.name).join(', ')}`
        : '')

    const payload: Record<string, unknown> = {
      conversation_id: activeId,
      sender_id: meId,
      sender_name: meName,
      content,
    }
    if (attachments.length) {
      payload.attachments = attachments.map((a) => ({
        id: a.id,
        name: a.name,
        mime: a.mime,
        size: a.size,
        path: a.path,
        kind: a.kind,
      }))
    }

    // Garante participação (ex.: Geral após convite) antes do INSERT
    try {
      await supabase.rpc('chat_ensure_participante', {
        p_conversation_id: activeId,
      })
    } catch (e) {
      console.warn('[chat] chat_ensure_participante', e)
    }

    {
      const convAtiva = conversasRef.current.find((c) => c.id === activeId)
      if (convAtiva?.fechado) {
        const souAdmin = convAtiva.members.some((m) => m.user_id === meId && m.role === 'admin')
        if (!souAdmin) {
          setEnviando(false)
          setErro('Este grupo está fechado. Só administradores podem enviar mensagens.')
          setInput((prev) => prev || texto)
          return
        }
      }
    }

    let { data, error } = await supabase
      .from('chat_messages')
      .insert(payload)
      .select()
      .single()
    chatResult({ data, error }, 'chat_messages', 'insert')

    // Migration ainda não aplicada: tenta sem attachments
    if (error && /attachments|schema cache|column/i.test(error.message || '')) {
      const retry = await supabase
        .from('chat_messages')
        .insert({
          conversation_id: activeId,
          sender_id: meId,
          sender_name: meName,
          content:
            content +
            (attachments.length
              ? `\n[Anexos: ${attachments.map((a) => a.name).join(', ')}]`
              : ''),
        })
        .select()
        .single()
      chatResult(retry, 'chat_messages', 'insert')
      data = retry.data
      error = retry.error
    }

    setEnviando(false)
    if (error) {
      setErro(erroEnvioMensagem(error))
      setInput((prev) => prev || texto)
      return
    }
    if (data) {
      const msg = data as ChatMessage
      if (attachments.length && !msg.attachments?.length) {
        msg.attachments = attachments
      }
      // Assina URLs para preview imediato
      if (msg.attachments?.length) {
        for (const a of msg.attachments) {
          if (a.path && !a.url) {
            a.url = await urlAssinadaAnexo(supabase, a.path)
          }
        }
      }
      setMsgs((prev) => mesclarMensagens(prev, [msg]))
      setAtBottom(true)
      anexos.clear()
      if (officeId) {
        void emitChatOfficeBroadcast(officeId, ChatBcEvent.NOVA_MSG, {
          msg: msg as unknown as Record<string, unknown>,
        })
      }
    }
    inputRef.current?.focus()
  }

  function abrirPerfilMembro(userId: string) {
    if (!userId) return
    openMemberProfile(userId)
  }

  function membroParaCartao(userId: string): ContactCardMember | null {
    if (!userId) return null
    const t = team.find((x) => x.id === userId)
    const convM = active?.members.find((m) => m.user_id === userId)
    const nomeBruto = t?.name || convM?.name || null
    const officeNome = currentOffice?.nome || null
    const nome =
      nomeBruto && !pareceNomeEscritorioLocal(nomeBruto, officeNome)
        ? nomeBruto
        : nomeExibicao({
            name: nomeBruto,
            email: t?.email,
            office_name: officeNome,
          })
    return {
      id: userId,
      name: nome || t?.email || 'Participante',
      cargo: cargoDe(userId, t?.roleNome || convM?.cargo) || t?.roleNome || convM?.cargo || null,
      email: t?.email || null,
      logo_url: t?.logo_url || convM?.logo_url || null,
      roleCor: t?.roleCor || null,
      roleNome: t?.roleNome || null,
      isOwner: !!t?.isOwner,
      unidade: officeNome,
    }
  }

  function abrirCartaoContato(userId: string, anchorEl?: HTMLElement | null) {
    if (!userId) return
    const card = membroParaCartao(userId)
    if (!card) return
    setContatoAnchorEl(anchorEl || null)
    setContatoAberto(card)
  }

  function fecharCartaoContato() {
    setContatoAberto(null)
    setContatoAnchorEl(null)
  }

  async function conversarPrivadoDoCartao(userId: string) {
    fecharCartaoContato()
    if (!meId || !officeId || userId === meId) return
    await abrirOuCriarPrivada(userId, meId, officeId, team)
  }

  function verPerfilDoCartao(userId: string) {
    fecharCartaoContato()
    abrirPerfilMembro(userId)
  }

  function adminActionsDoCartao(userId: string): ContactCardAdminActions | null {
    if (!active || !meId || !contatoAberto) return null
    if (active.type !== 'group') return null
    const souAdmin = active.members.some((m) => m.user_id === meId && m.role === 'admin')
    if (!souAdmin) return null
    if (userId === meId) return null
    const target = active.members.find((m) => m.user_id === userId)
    const targetIsAdmin = target?.role === 'admin'
    const nome = contatoAberto.name
    return {
      targetIsAdmin: !!targetIsAdmin,
      onToggleAdmin: () => {
        void (async () => {
          const { error } = await rpcSetAdmin(supabase, active.id, userId, !targetIsAdmin)
          if (error) {
            alert(erroChatGrupo(error, 'Não foi possível alterar o admin.'))
            return
          }
          fecharCartaoContato()
          if (meId && officeId) {
            const lista = await recarregarConversas(meId, officeId, team)
            if (activeId) {
              const conv = lista.find((c) => c.id === activeId)
              await carregarMensagens(activeId, ocultaEmDe(conv))
            }
          }
        })()
      },
      onRemoveFromGroup: () => {
        if (!confirm(`Remover ${nome} do grupo?`)) return
        void (async () => {
          const { error } = await rpcRemoverMembro(supabase, active.id, userId)
          if (error) {
            alert(erroChatGrupo(error, 'Não foi possível remover.'))
            return
          }
          fecharCartaoContato()
          if (meId && officeId) {
            await recarregarConversas(meId, officeId, team)
          }
        })()
      },
    }
  }

  function selecionarConversa(id: string) {
    setActiveId(id)
    setMobileShowChat(true)
    setInfoOpen(false)
    setMostrarBuscaConversa(false)
    setBuscaNaConversa('')
  }

  function nomeRemetente(senderId: string, senderName: string | null, isMe: boolean): string {
    const membro = team.find((t) => t.id === senderId)
    // Não usar `active` aqui — declarado mais abaixo; resolve via activeId.
    const convM = conversas
      .find((c) => c.id === activeId)
      ?.members.find((m) => m.user_id === senderId)
    const officeNome = currentOffice?.nome || null
    if (isMe) {
      // Próprio usuário: nunca "Membro" — meName / lawyers.name / perfil
      return (
        nomePessoaUtil(meName, officeNome) ||
        nomePessoaUtil(profileLawyer?.name, officeNome) ||
        nomePessoaUtil(membro?.display_name, officeNome) ||
        nomePessoaUtil(membro?.name, officeNome) ||
        nomePessoaUtil(senderName, officeNome) ||
        'Você'
      )
    }
    // Terceiros: nome real em team / office_members / sender_name; "Membro" só no fim
    const resolvido =
      nomePessoaUtil(membro?.display_name, officeNome) ||
      nomePessoaUtil(membro?.name, officeNome) ||
      nomePessoaUtil(convM?.name, officeNome) ||
      nomePessoaUtil(senderName, officeNome)
    if (resolvido) return resolvido
    const rotulo = nomeExibicao({
      display_name: membro?.display_name,
      name: nomePessoaUtil(membro?.name, officeNome),
      email: membro?.email,
      office_name: officeNome,
    })
    return rotulo === 'Sem nome' || !rotulo ? 'Membro' : rotulo
  }

  function voltarListaMobile() {
    setMobileShowChat(false)
    setInfoOpen(false)
  }

  function mensagemLidaPorOutros(msg: ChatMessage, members: ConvMember[]) {
    const outros = members.filter((m) => m.user_id !== meId)
    if (outros.length === 0) return false
    return outros.every((m) => {
      const at = peerReads[m.user_id]
      return at && at >= msg.created_at
    })
  }

  const active = conversas.find((c) => c.id === activeId) || null
  const buscaNorm = busca.trim().toLowerCase()

  const membrosNova = team.filter((t) => t.id !== meId)
  const buscaPrivadaNorm = buscaPrivada.trim().toLowerCase()
  const membrosPrivada = buscaPrivadaNorm
    ? membrosNova.filter(
        (m) =>
          m.name.toLowerCase().includes(buscaPrivadaNorm) ||
          (m.email || '').toLowerCase().includes(buscaPrivadaNorm) ||
          (m.roleNome || '').toLowerCase().includes(buscaPrivadaNorm)
      )
    : membrosNova

  /** DM existente por user_id do outro participante. */
  const dmPorUserId = useMemo(() => {
    const map = new Map<string, ConversationWithDetails>()
    if (!meId) return map
    for (const c of conversas) {
      if (c.type !== 'private') continue
      const outro = c.members.find((m) => m.user_id !== meId)
      if (outro) map.set(outro.user_id, c)
    }
    return map
  }, [conversas, meId])

  const matchBuscaTexto = useCallback(
    (nome: string, last?: string | null, cargo?: string | null) => {
      if (!buscaNorm) return true
      return (
        nome.toLowerCase().includes(buscaNorm) ||
        (last || '').toLowerCase().includes(buscaNorm) ||
        (cargo || '').toLowerCase().includes(buscaNorm) ||
        false
      )
    },
    [buscaNorm]
  )

  /**
   * Lista unificada por filtro:
   * - Pessoais: todos os membros (com ou sem DM), exclui o usuário logado
   * - Tudo: só conversas com atividade (pessoas sem DM não entram, exceto na busca)
   * - Grupos / Não lidas: só conversas filtradas
   */
  const itensLista: ItemLista[] = useMemo(() => {
    const matchConv = (c: ConversationWithDetails) => {
      const nome = nomeConversa(c, c.members, meId || '')
      return matchBuscaTexto(nome, c.last_message_content)
    }
    const matchPessoa = (m: OfficeMemberUI) => matchBuscaTexto(m.name, null, m.roleNome)

    if (filtro === 'pessoais') {
      const com: { sort: string; item: ItemLista }[] = []
      const sem: { name: string; item: ItemLista }[] = []
      for (const m of membrosNova) {
        const conv = dmPorUserId.get(m.id)
        if (conv && conv.last_message_at) {
          if (!matchConv(conv) && !matchPessoa(m)) continue
          com.push({
            sort: conv.last_message_at,
            item: { key: conv.id, kind: 'conv', c: conv },
          })
        } else if (conv) {
          // DM vazia: no fim, com as pessoas sem conversa (alfa)
          if (!matchConv(conv) && !matchPessoa(m)) continue
          sem.push({ name: m.name, item: { key: conv.id, kind: 'conv', c: conv } })
        } else if (matchPessoa(m)) {
          sem.push({
            name: m.name,
            item: { key: `pessoa-${m.id}`, kind: 'pessoa', m },
          })
        }
      }
      com.sort((a, b) => b.sort.localeCompare(a.sort))
      sem.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
      return [...com.map((x) => x.item), ...sem.map((x) => x.item)]
    }

    const base = conversasVisiveis.filter((c) => {
      if (filtro === 'nao_lidas' && c.unreadCount <= 0) return false
      if (filtro === 'grupos' && c.type !== 'group' && c.type !== 'general') return false
      // Tudo: pessoas sem mensagem não entram (só na aba Pessoais / busca)
      if (filtro === 'tudo' && c.type === 'private' && !c.last_message_at) return false
      return matchConv(c)
    })

    const items: ItemLista[] = base.map((c) => ({ key: c.id, kind: 'conv' as const, c }))

    // Busca no topo: pessoas e grupos ao mesmo tempo (Tudo)
    if (buscaNorm && filtro === 'tudo') {
      const extra = membrosNova
        .filter((m) => !dmPorUserId.has(m.id) && matchPessoa(m))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
      for (const m of extra) {
        items.push({ key: `pessoa-${m.id}`, kind: 'pessoa', m })
      }
    }

    return items
  }, [filtro, conversasVisiveis, membrosNova, dmPorUserId, meId, buscaNorm, matchBuscaTexto])

  const msgsVisiveis = buscaNaConversa.trim()
    ? msgs.filter((m) => m.content.toLowerCase().includes(buscaNaConversa.trim().toLowerCase()))
    : msgs
  const grupos = agruparMensagens(msgsVisiveis)

  const activeNome = active
    ? active.type === 'general'
      ? active.name || 'Geral do escritório'
      : nomeConversa(active, active.members, meId || '')
    : ''

  const activeSubtitulo = (() => {
    if (!active) return ''
    if (active.type === 'private') {
      const outro = active.members.find((m) => m.user_id !== meId)
      return cargoDe(outro?.user_id || '', outro?.cargo) || 'Conversa pessoal'
    }
    const n = active.members.length || team.length
    return `${n} participante${n === 1 ? '' : 's'}`
  })()

  const activeAvatar = (() => {
    if (!active) {
      return {
        nome: '',
        logo: null as string | null,
        cor: null as string | null,
        roleNome: null as string | null,
        isOwner: false,
        showRoleDot: false,
      }
    }
    if (active.type === 'private') {
      const outro = active.members.find((m) => m.user_id !== meId)
      const t = team.find((x) => x.id === outro?.user_id)
      return {
        nome: activeNome,
        logo: t?.logo_url || outro?.logo_url || null,
        cor: t?.roleCor || null,
        roleNome: t?.roleNome || null,
        isOwner: !!t?.isOwner,
        showRoleDot: true,
      }
    }
    return {
      nome: activeNome,
      logo: active.photo_url || null,
      cor: null,
      roleNome: null,
      isOwner: false,
      showRoleDot: false,
    }
  })()

  const chips: { id: FiltroLista; label: string }[] = [
    { id: 'tudo', label: 'Tudo' },
    { id: 'nao_lidas', label: 'Não lidas' },
    { id: 'grupos', label: 'Grupos' },
    { id: 'pessoais', label: 'Pessoais' },
  ]

  if (loading) {
    return (
      <PageContainer variant="app" hideBack>
        <div className="flex-1 flex items-center justify-center">
          <div
            className="w-8 h-8 rounded-full border-2 animate-spin"
            style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
            aria-label="Carregando conversas"
          />
        </div>
      </PageContainer>
    )
  }

  if (loadTimedOut) {
    return (
      <PageContainer variant="app" hideBack>
        <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center">
          <AlertCircle size={28} color="#F87171" />
          <p className="text-sm" style={{ color: muted }}>
            {erro || 'Não foi possível carregar as conversas a tempo.'}
          </p>
          <button
            type="button"
            className="px-4 py-2 rounded-xl text-sm font-semibold"
            style={{ background: '#D4AF37', color: '#1A1A1A' }}
            onClick={() => {
              setErro(null)
              setLoadTimedOut(false)
              setLoading(true)
              setLoadAttempt((n) => n + 1)
            }}
          >
            Tentar de novo
          </button>
        </div>
      </PageContainer>
    )
  }

  if (!officeId) {
    const progresso =
      progressoCadastro || {
        percent: 0,
        completo: false,
        pendentes: [
          {
            id: 'nome_escritorio',
            label: 'Nome do escritório/sociedade',
            href: '/institucional?tab=escritorio&campo=nome',
          },
        ],
      }
    return (
      <PageContainer hideBack>
        <div className="flex-1 flex items-center justify-center px-4 py-10">
          <CadastroIncompletoCard
            progresso={progresso}
            nomeArea="Chat Interno"
            isLight={isLight}
            onAtuarSemEscritorio={
              podeAtuarSemEscritorio
                ? async () => {
                    const ok = await atuarSemEscritorio()
                    if (ok) {
                      await refreshOffices()
                      await refreshCadastro()
                    }
                  }
                : undefined
            }
          />
        </div>
      </PageContainer>
    )
  }

  const listaColuna = (
    <div
      data-tour="chat-lista"
      className={[
        'flex flex-col min-h-0 h-full',
        'w-full md:w-[380px] md:flex-shrink-0 md:border-r',
        // Mobile: lista em fluxo normal (sem absolute) para não sumir atrás do painel vazio.
        mobileShowChat ? 'hidden md:flex' : 'flex',
      ].join(' ')}
      style={{ background: panelBg, borderColor: border }}
    >
      {/* Cabeçalho Conversas */}
      <div className="flex items-center gap-2 px-3 h-14 flex-shrink-0" style={{ borderBottom: `1px solid ${border}` }}>
        <button
          type="button"
          onClick={() => router.push('/dashboard')}
          className="inline-flex items-center justify-center w-8 h-8 rounded-full hover:bg-black/5"
          style={{ color: muted }}
          aria-label="Voltar"
          title="Voltar"
        >
          <ArrowLeft size={18} />
        </button>
        <h2 className="flex-1 text-[17px] font-semibold truncate" style={{ color: text }}>
          Conversas
        </h2>
        <div className="relative" data-tour="chat-nova">
          <IconBtn
            label="Nova conversa ou grupo"
            muted={muted}
            onClick={() => {
              setMenuPlusAberto((v) => !v)
              setMenuMaisAberto(false)
            }}
          >
            <Plus size={18} />
          </IconBtn>
          {menuPlusAberto && (
            <div
              className="absolute right-0 top-10 z-30 min-w-[200px] rounded-xl py-1 shadow-lg"
              style={{ background: surface, border: `1px solid ${border}` }}
            >
              <button
                type="button"
                className="w-full text-left px-3 py-2.5 text-sm hover:bg-black/5 flex items-center gap-2"
                style={{ color: text }}
                onClick={() => {
                  setMenuPlusAberto(false)
                  setNovaAberta(true)
                  setCriandoGrupo(false)
                  setErroGrupo(null)
                  setBuscaPrivada('')
                  resetWizardGrupo()
                }}
              >
                <MessageSquare size={15} style={{ color: muted }} />
                Nova conversa
              </button>
              <button
                type="button"
                className="w-full text-left px-3 py-2.5 text-sm hover:bg-black/5 flex items-center gap-2"
                style={{ color: text }}
                onClick={() => {
                  setMenuPlusAberto(false)
                  setNovaAberta(true)
                  setCriandoGrupo(true)
                  resetWizardGrupo()
                  setBuscaPrivada('')
                  setErroGrupo(null)
                }}
              >
                <Users size={15} style={{ color: muted }} />
                Novo grupo
              </button>
            </div>
          )}
        </div>
        <div className="relative">
          <IconBtn
            label="Mais opções"
            muted={muted}
            onClick={() => {
              setMenuMaisAberto((v) => !v)
              setMenuPlusAberto(false)
            }}
          >
            <MoreVertical size={18} />
          </IconBtn>
          {menuMaisAberto && (
            <div
              className="absolute right-0 top-10 z-30 min-w-[180px] rounded-xl py-1 shadow-lg"
              style={{ background: surface, border: `1px solid ${border}` }}
            >
              <button
                type="button"
                className="w-full text-left px-3 py-2 text-sm hover:bg-black/5"
                style={{ color: text }}
                onClick={() => {
                  setMenuMaisAberto(false)
                  setFiltro('nao_lidas')
                }}
              >
                Filtrar não lidas
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Busca — abaixo do header interno da coluna (não sob o header do dashboard) */}
      <div className="px-3 pt-2 pb-1 flex-shrink-0 relative z-[1]">
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: muted }} />
          <input
            id="chat-busca-conversas"
            name="busca_conversas"
            aria-label="Buscar conversas"
            autoComplete="off"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Pesquisar ou começar uma nova conversa"
            className="w-full pl-9 pr-3 text-sm rounded-lg outline-none"
            style={{
              height: 38,
              background: isLight ? '#EFEDE7' : '#1A1A1A',
              color: text,
              border: `1px solid ${border}`,
            }}
          />
        </div>
      </div>

      {/* Filtros */}
      <div className="flex gap-1.5 px-3 py-2.5 overflow-x-auto flex-shrink-0">
        {chips.map((c) => {
          const on = filtro === c.id
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setFiltro(c.id)}
              className="px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors"
              style={{
                background: on ? (isLight ? '#F5E6B8' : 'rgba(212,175,55,0.22)') : isLight ? '#EFEDE7' : '#1A1A1A',
                color: on ? (isLight ? '#5A4A18' : '#F5DC82') : muted,
                border: on ? '1px solid rgba(212,175,55,0.45)' : `1px solid ${border}`,
              }}
            >
              {c.label}
            </button>
          )
        })}
      </div>

      {/* Nova conversa / grupo */}
      {novaAberta && (
        <div
          className="mx-3 mb-2 rounded-xl p-2 flex-shrink-0 max-h-72 overflow-y-auto"
          style={{ background: surface, border: `1px solid ${border}` }}
        >
          <div className="flex items-center justify-between mb-1.5 px-1">
            <div className="text-[10px] font-bold tracking-widest" style={{ color: muted }}>
              {criandoGrupo ? 'NOVO GRUPO' : 'NOVA CONVERSA'}
            </div>
            <button
              type="button"
              className="text-[11px] font-medium"
              style={{ color: '#D4AF37' }}
              onClick={() => {
                setCriandoGrupo((v) => !v)
                resetWizardGrupo()
                setBuscaPrivada('')
              }}
            >
              {criandoGrupo ? 'Pessoal' : 'Grupo'}
            </button>
          </div>

          {criandoGrupo ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2 px-1 text-[10px]" style={{ color: muted }}>
                <span style={{ color: grupoStep === 1 ? '#D4AF37' : muted }}>1. Pessoas</span>
                <span>→</span>
                <span style={{ color: grupoStep === 2 ? '#D4AF37' : muted }}>2. Nome e foto</span>
              </div>
              {grupoStep === 1 ? (
                <>
                  <div className="relative">
                    <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2" style={{ color: muted }} />
                    <input
                      value={buscaPrivada}
                      onChange={(e) => setBuscaPrivada(e.target.value)}
                      placeholder="Buscar participante"
                      className="w-full pl-7 pr-2 py-1.5 text-xs rounded-lg outline-none"
                      style={{ background: surfaceAlt, color: text, border: `1px solid ${border}` }}
                    />
                  </div>
                  {membrosPrivada.map((m) => {
                    const checked = grupoMembros.includes(m.id)
                    return (
                      <label key={m.id} className="flex items-center gap-2 px-1 py-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setGrupoMembros((prev) =>
                              checked ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                            )
                            if (erroGrupo) setErroGrupo(null)
                          }}
                        />
                        <Avatar
                          nome={m.name}
                          logo={m.logo_url}
                          size={28}
                          roleCor={m.roleCor}
                          roleNome={m.roleNome}
                          isOwner={m.isOwner}
                          surfaceColor={isLight ? '#FFFFFF' : '#14120C'}
                        />
                        <span className="text-xs truncate" style={{ color: text }}>
                          {m.name}
                        </span>
                      </label>
                    )
                  })}
                  {erroGrupo && (
                    <p className="text-[11px] px-1" style={{ color: '#F87171' }}>
                      {erroGrupo}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (grupoMembros.length === 0) {
                        setErroGrupo('Selecione ao menos um participante.')
                        return
                      }
                      setErroGrupo(null)
                      setGrupoStep(2)
                    }}
                    className="btn-gold w-full py-2 rounded-lg text-xs font-semibold"
                  >
                    Avançar ({grupoMembros.length})
                  </button>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-3 px-1">
                    <button
                      type="button"
                      onClick={() => grupoFotoRef.current?.click()}
                      className="relative w-14 h-14 rounded-full flex items-center justify-center overflow-hidden flex-shrink-0"
                      style={{
                        background: surfaceAlt,
                        border: `1px dashed ${border}`,
                        color: muted,
                      }}
                      aria-label="Foto do grupo (opcional)"
                    >
                      {grupoFotoPreview ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={grupoFotoPreview} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <Camera size={18} />
                      )}
                    </button>
                    <input
                      ref={grupoFotoRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null
                        e.target.value = ''
                        if (grupoFotoPreview) URL.revokeObjectURL(grupoFotoPreview)
                        setGrupoFotoFile(file)
                        setGrupoFotoPreview(file ? URL.createObjectURL(file) : null)
                      }}
                    />
                    <div className="text-[11px]" style={{ color: muted }}>
                      Foto opcional · {grupoMembros.length} selecionado{grupoMembros.length === 1 ? '' : 's'}
                    </div>
                  </div>
                  <input
                    value={grupoNome}
                    onChange={(e) => {
                      setGrupoNome(e.target.value)
                      if (erroGrupo) setErroGrupo(null)
                    }}
                    placeholder="Nome do grupo (obrigatório)"
                    className="w-full px-2 py-1.5 text-sm rounded-lg outline-none"
                    style={{ background: surfaceAlt, color: text, border: `1px solid ${border}` }}
                  />
                  <textarea
                    value={grupoDesc}
                    onChange={(e) => setGrupoDesc(e.target.value)}
                    placeholder="Descrição (opcional)"
                    rows={2}
                    className="w-full px-2 py-1.5 text-xs rounded-lg outline-none resize-none"
                    style={{ background: surfaceAlt, color: text, border: `1px solid ${border}` }}
                  />
                  {erroGrupo && (
                    <p className="text-[11px] px-1" style={{ color: '#F87171' }}>
                      {erroGrupo}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setGrupoStep(1)}
                      className="flex-1 py-2 rounded-lg text-xs"
                      style={{ border: `1px solid ${border}`, color: muted }}
                    >
                      Voltar
                    </button>
                    <button
                      type="button"
                      disabled={criandoGrupoBusy}
                      onClick={() => void criarGrupo()}
                      className="btn-gold flex-[2] py-2 rounded-lg text-xs font-semibold disabled:opacity-50"
                    >
                      {criandoGrupoBusy ? 'Criando…' : 'Criar'}
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : membrosNova.length === 0 ? (
            <p className="text-xs px-1 py-2" style={{ color: muted }}>
              Nenhum outro membro no escritório.
            </p>
          ) : (
            <div className="space-y-1">
              <div className="relative mb-1">
                <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2" style={{ color: muted }} />
                <input
                  value={buscaPrivada}
                  onChange={(e) => setBuscaPrivada(e.target.value)}
                  placeholder="Buscar por nome"
                  className="w-full pl-7 pr-2 py-1.5 text-xs rounded-lg outline-none"
                  style={{ background: surfaceAlt, color: text, border: `1px solid ${border}` }}
                />
              </div>
              {membrosPrivada.length === 0 ? (
                <p className="text-xs px-1 py-2" style={{ color: muted }}>
                  Nenhum membro encontrado.
                </p>
              ) : (
                membrosPrivada.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setNovaAberta(false)
                      setBuscaPrivada('')
                      if (meId && officeId) void abrirOuCriarPrivada(m.id, meId, officeId, team)
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left hover:bg-black/5"
                  >
                    <Avatar
                      nome={m.name}
                      logo={m.logo_url}
                      size={28}
                      roleCor={m.roleCor}
                      roleNome={m.roleNome}
                      isOwner={m.isOwner}
                      surfaceColor={isLight ? '#FFFFFF' : '#14120C'}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate" style={{ color: text }}>
                        {m.name}
                      </div>
                      {m.roleNome && (
                        <div className="text-[10px] truncate" style={{ color: '#D4AF37' }}>
                          {m.roleNome}
                        </div>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Lista */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        {itensLista.length === 0 && (
          <p className="text-xs text-center px-4 py-8" style={{ color: muted }}>
            {filtro === 'pessoais'
              ? 'Nenhuma pessoa no escritório.'
              : 'Nenhuma conversa encontrada.'}
          </p>
        )}
        {itensLista.map((item) => {
          if (item.kind === 'pessoa') {
            const m = item.m
            const cargo = m.roleNome || cargoDe(m.id, m.cargo) || ''
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setCtxMenu(null)
                  setNovaAberta(false)
                  setMenuPlusAberto(false)
                  if (meId && officeId) void abrirOuCriarPrivada(m.id, meId, officeId, team)
                }}
                className="w-full flex items-center gap-3 px-3 text-left transition-colors"
                style={{
                  height: 72,
                  background: 'transparent',
                  borderBottom: `1px solid ${border}`,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = listHover
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent'
                }}
              >
                <Avatar
                  nome={m.name}
                  logo={m.logo_url}
                  size={48}
                  roleCor={m.roleCor}
                  roleNome={m.roleNome}
                  isOwner={m.isOwner}
                  surfaceColor={isLight ? '#FFFFFF' : '#0F0F0F'}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[15px] font-semibold truncate flex-1" style={{ color: text }}>
                      {m.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[13px] truncate flex-1" style={{ color: muted }}>
                      {cargo || 'Sem conversa'}
                    </span>
                  </div>
                </div>
              </button>
            )
          }

          const c = item.c
          const nome = nomeConversa(c, c.members, meId || '')
          const ativo = c.id === activeId
          const outro =
            c.type === 'private' ? c.members.find((m) => m.user_id !== meId) : null
          const membroOutro = outro ? team.find((t) => t.id === outro.user_id) : null
          const logo =
            c.type === 'group' || c.type === 'general'
              ? c.photo_url || null
              : membroOutro?.logo_url || outro?.logo_url || null
          const lastMine =
            !!c.last_message_sender &&
            (c.last_message_sender === meName ||
              team.find((t) => t.id === meId)?.name === c.last_message_sender)
          // Prévia = last_message_* desta conversa (nunca de outro canal)
          const temMensagem = Boolean(c.last_message_content?.trim())
          const previewSemMsg =
            c.type === 'private'
              ? cargoDe(outro?.user_id || '', membroOutro?.roleNome || outro?.cargo) || 'Sem conversa'
              : isCanalTodasUnidades(c)
                ? c.description?.trim() || 'Canal entre matriz e filiais'
                : c.type === 'general'
                  ? 'Canal da unidade'
                  : 'Sem mensagens'

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setCtxMenu(null)
                selecionarConversa(c.id)
              }}
              onContextMenu={(e) => {
                e.preventDefault()
                setCtxMenu({ id: c.id, x: e.clientX, y: e.clientY })
              }}
              onPointerDown={(e) => {
                if (e.pointerType !== 'touch') return
                const target = e.currentTarget
                const timer = window.setTimeout(() => {
                  const rect = target.getBoundingClientRect()
                  setCtxMenu({ id: c.id, x: rect.left + 24, y: rect.top + 24 })
                }, 550)
                const clear = () => window.clearTimeout(timer)
                target.addEventListener('pointerup', clear, { once: true })
                target.addEventListener('pointerleave', clear, { once: true })
                target.addEventListener('pointercancel', clear, { once: true })
              }}
              className="w-full flex items-center gap-3 px-3 text-left transition-colors"
              style={{
                height: 72,
                background: ativo ? listActive : 'transparent',
                borderBottom: `1px solid ${border}`,
                boxShadow: ativo ? 'inset 3px 0 0 #D4AF37' : undefined,
              }}
              onMouseEnter={(e) => {
                if (!ativo) e.currentTarget.style.background = listHover
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = ativo ? listActive : 'transparent'
              }}
            >
              <Avatar
                nome={c.type === 'general' ? c.name || 'Geral' : nome}
                logo={logo}
                size={48}
                roleCor={
                  c.type === 'private'
                    ? membroOutro?.roleCor || team.find((t) => t.id === outro?.user_id)?.roleCor
                    : null
                }
                roleNome={
                  c.type === 'private'
                    ? membroOutro?.roleNome || team.find((t) => t.id === outro?.user_id)?.roleNome
                    : null
                }
                isOwner={
                  c.type === 'private'
                    ? membroOutro?.isOwner || team.find((t) => t.id === outro?.user_id)?.isOwner
                    : false
                }
                accentColor={c.type === 'general' || c.type === 'group' ? '#D4AF37' : undefined}
                showRoleDot={c.type === 'private'}
                surfaceColor={isLight ? '#FFFFFF' : '#0F0F0F'}
                initialsFallback={iniciaisCanalChat(
                  c.type,
                  c.type === 'general' ? c.name || 'Geral' : nome,
                )}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[15px] font-semibold truncate flex-1" style={{ color: text }}>
                    {c.type === 'general' ? c.name || 'Geral do escritório' : nome}
                    {c.muted && (
                      <BellOff size={12} className="inline ml-1 opacity-70" style={{ color: muted }} />
                    )}
                  </span>
                  {c.last_message_at && temMensagem && (
                    <span
                      className="text-[11px] flex-shrink-0"
                      style={{ color: c.unreadCount ? '#D4AF37' : muted }}
                    >
                      {formatarDataCurta(c.last_message_at)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span
                    className="text-[13px] truncate flex-1 flex items-center gap-1"
                    style={{ color: muted }}
                  >
                    {lastMine && temMensagem && (
                      <CheckCheck size={14} className="flex-shrink-0" style={{ color: '#D4AF37' }} />
                    )}
                    <span className="truncate">
                      {temMensagem ? c.last_message_content : previewSemMsg}
                    </span>
                  </span>
                  <UnreadBadge count={c.unreadCount} />
                </div>
              </div>
            </button>
          )
        })}
      </div>
      {ctxMenu && (
        <div
          className="fixed z-50 min-w-[200px] rounded-xl py-1 shadow-lg"
          style={{
            left: Math.min(ctxMenu.x, typeof window !== 'undefined' ? window.innerWidth - 220 : ctxMenu.x),
            top: Math.min(ctxMenu.y, typeof window !== 'undefined' ? window.innerHeight - 160 : ctxMenu.y),
            background: surface,
            border: `1px solid ${border}`,
          }}
        >
          {conversaEstaSilenciada(conversas.find((c) => c.id === ctxMenu.id)) ? (
            <button
              type="button"
              className="w-full text-left px-3 py-2 text-sm hover:bg-black/5"
              style={{ color: text }}
              onClick={() => void silenciarConversaLocal(ctxMenu.id, 'reativar')}
            >
              Reativar som
            </button>
          ) : silencioMenuId === ctxMenu.id ? (
            (
              [
                ['8h', 'Por 8 horas'],
                ['1semana', 'Por 1 semana'],
                ['sempre', 'Sempre'],
              ] as [OpcaoSilencio, string][]
            ).map(([op, label]) => (
              <button
                key={op}
                type="button"
                className="w-full text-left px-3 py-2 text-sm hover:bg-black/5"
                style={{ color: text }}
                onClick={() => void silenciarConversaLocal(ctxMenu.id, op)}
              >
                {label}
              </button>
            ))
          ) : (
            <button
              type="button"
              className="w-full text-left px-3 py-2 text-sm hover:bg-black/5"
              style={{ color: text }}
              onClick={() => setSilencioMenuId(ctxMenu.id)}
            >
              Silenciar
            </button>
          )}
          <button
            type="button"
            className="w-full text-left px-3 py-2 text-sm hover:bg-black/5"
            style={{ color: text }}
            onClick={() => void apagarConversaLocal(ctxMenu.id)}
          >
            Apagar conversa
          </button>
          <button
            type="button"
            className="w-full text-left px-3 py-2 text-sm hover:bg-black/5"
            style={{ color: muted }}
            onClick={() => {
              setCtxMenu(null)
              setSilencioMenuId(null)
            }}
          >
            Cancelar
          </button>
        </div>
      )}
    </div>
  )

  const conversaPainel = (
    <FileDropZone
      className={[
        'flex-1 min-w-0 min-h-0 flex-col relative',
        mobileShowChat
          ? 'flex max-md:absolute max-md:inset-0 max-md:z-10 max-md:flex-1'
          : 'hidden md:flex', // FileDropZone respeita `hidden` (sem display:flex inline)
      ].join(' ')}
      disabled={!active || enviando}
      enablePaste={Boolean(active)}
      onFiles={(files) => void anexos.addFiles(files)}
    >
      <div
        className="flex-1 min-w-0 min-h-0 flex flex-col relative h-full"
        style={{ background: surfaceAlt }}
      >
      {!active ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Marple" className="w-16 h-16 object-contain opacity-90" />
          <div>
            <div className="text-xl font-black mb-1">
              <span style={{ color: text }}>Mar</span>
              <span className="text-gradient-gold">ple</span>
            </div>
            <p className="text-sm" style={{ color: muted }}>
              Selecione uma conversa
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Header conversa */}
          <div
            className="flex items-center gap-3 px-3 h-14 flex-shrink-0 cursor-pointer"
            style={{ background: panelBg, borderBottom: `1px solid ${border}` }}
            onClick={() => setInfoOpen(true)}
          >
            <button
              type="button"
              className="md:hidden inline-flex items-center justify-center w-8 h-8 rounded-full"
              style={{ color: muted }}
              aria-label="Voltar às conversas"
              onClick={(e) => {
                e.stopPropagation()
                voltarListaMobile()
              }}
            >
              <ArrowLeft size={18} />
            </button>
            <Avatar
              nome={activeAvatar.nome}
              logo={activeAvatar.logo}
              size={40}
              roleCor={activeAvatar.cor}
              roleNome={activeAvatar.roleNome}
              isOwner={activeAvatar.isOwner}
              accentColor={activeAvatar.showRoleDot ? undefined : '#D4AF37'}
              showRoleDot={activeAvatar.showRoleDot}
              surfaceColor={isLight ? '#FFFFFF' : '#0F0F0F'}
              initialsFallback={
                active && (active.type === 'general' || active.type === 'group')
                  ? iniciaisCanalChat(active.type, activeNome)
                  : undefined
              }
            />
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-semibold truncate" style={{ color: text }}>
                {activeNome}
              </div>
              <div className="text-[12px] truncate" style={{ color: muted }}>
                {activeSubtitulo}
              </div>
            </div>
            <div className="relative flex items-center" onClick={(e) => e.stopPropagation()}>
              <IconBtn
                label="Buscar na conversa"
                muted={muted}
                onClick={() => setMostrarBuscaConversa((v) => !v)}
              >
                <Search size={18} />
              </IconBtn>
              <IconBtn
                label="Mais opções da conversa"
                muted={muted}
                onClick={() => setMenuConversaAberto((v) => !v)}
              >
                <MoreVertical size={18} />
              </IconBtn>
              {menuConversaAberto && active && (
                <div
                  className="absolute right-0 top-10 z-30 min-w-[200px] rounded-xl py-1 shadow-lg"
                  style={{ background: surface, border: `1px solid ${border}` }}
                >
                  <button
                    type="button"
                    className="w-full text-left px-3 py-2 text-sm hover:bg-black/5"
                    style={{ color: text }}
                    onClick={() => {
                      setMenuConversaAberto(false)
                      setInfoOpen(true)
                    }}
                  >
                    Dados da conversa
                  </button>
                  {conversaEstaSilenciada(active) ? (
                    <button
                      type="button"
                      className="w-full text-left px-3 py-2 text-sm hover:bg-black/5"
                      style={{ color: text }}
                      onClick={() => {
                        setMenuConversaAberto(false)
                        void silenciarConversaLocal(active.id, 'reativar')
                      }}
                    >
                      Reativar som
                    </button>
                  ) : silencioMenuId === active.id ? (
                    (
                      [
                        ['8h', 'Por 8 horas'],
                        ['1semana', 'Por 1 semana'],
                        ['sempre', 'Sempre'],
                      ] as [OpcaoSilencio, string][]
                    ).map(([op, label]) => (
                      <button
                        key={op}
                        type="button"
                        className="w-full text-left px-3 py-2 text-sm hover:bg-black/5"
                        style={{ color: text }}
                        onClick={() => {
                          setMenuConversaAberto(false)
                          setSilencioMenuId(null)
                          void silenciarConversaLocal(active.id, op)
                        }}
                      >
                        {label}
                      </button>
                    ))
                  ) : (
                    <button
                      type="button"
                      className="w-full text-left px-3 py-2 text-sm hover:bg-black/5"
                      style={{ color: text }}
                      onClick={() => setSilencioMenuId(active.id)}
                    >
                      Silenciar
                    </button>
                  )}
                  <button
                    type="button"
                    className="w-full text-left px-3 py-2 text-sm hover:bg-black/5"
                    style={{ color: text }}
                    onClick={() => {
                      setMenuConversaAberto(false)
                      void apagarConversaLocal(active.id)
                    }}
                  >
                    Apagar conversa
                  </button>
                </div>
              )}
            </div>
          </div>

          {mostrarBuscaConversa && (
            <div className="px-3 py-2 flex-shrink-0" style={{ background: panelBg, borderBottom: `1px solid ${border}` }}>
              <input
                value={buscaNaConversa}
                onChange={(e) => setBuscaNaConversa(e.target.value)}
                placeholder="Buscar nesta conversa..."
                className="w-full px-3 py-2 text-sm rounded-lg outline-none"
                style={{ background: surface, color: text, border: `1px solid ${border}` }}
                autoFocus
              />
            </div>
          )}

          {/* Mensagens */}
          <div className="relative flex-1 min-h-0">
            <div
              ref={scrollRef}
              className="absolute inset-0 overflow-y-auto overscroll-contain px-3 md:px-8 py-3 space-y-1"
              style={
                fundoResolvido
                  ? {
                      backgroundImage: `linear-gradient(${isLight ? 'rgba(248,248,248,0.55)' : 'rgba(0,0,0,0.45)'}, ${isLight ? 'rgba(248,248,248,0.55)' : 'rgba(0,0,0,0.45)'}), url(${fundoResolvido})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      backgroundColor: surfaceAlt,
                    }
                  : {
                      backgroundImage: chatPattern,
                      backgroundSize: '24px 24px',
                      backgroundColor: surfaceAlt,
                    }
              }
            >
              {msgs.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full text-center">
                  <MessageSquare size={32} color="#555" className="mb-2" />
                  <p className="text-sm" style={{ color: muted }}>
                    Nenhuma mensagem ainda
                  </p>
                  <p className="text-xs" style={{ color: muted }}>
                    Seja o primeiro a enviar!
                  </p>
                </div>
              )}

              {grupos.map((g) => {
                const senderKey = String(g.senderId || '').trim()
                const isMe =
                  Boolean(senderKey) &&
                  (senderKey === meId || senderKey === user?.id)
                const membro = team.find((t) => t.id === senderKey)
                const nome = nomeRemetente(senderKey, g.senderName, isMe)
                const authorColor = corAutor(senderKey || g.senderId)
                // Outros à esquerda com nome em grupo/geral; próprio usuário à direita sem rótulo
                const showAuthor =
                  (active.type === 'group' || active.type === 'general') &&
                  Boolean(nome) &&
                  !isMe
                const sistema = isMensagemSistema(g.items[0])

                return (
                  <div key={g.key}>
                    {g.dayLabel && (
                      <div className="flex items-center justify-center my-3">
                        <span
                          className="text-[11px] font-medium px-3 py-1 rounded-lg shadow-sm"
                          style={{
                            background: isLight ? 'rgba(255,255,255,0.92)' : 'rgba(30,30,30,0.92)',
                            color: muted,
                          }}
                        >
                          {g.dayLabel}
                        </span>
                      </div>
                    )}
                    {sistema ? (
                      <div className="flex items-center justify-center my-2">
                        <span
                          className="text-[11px] px-3 py-1 rounded-lg text-center max-w-[85%]"
                          style={{
                            background: isLight ? 'rgba(255,255,255,0.85)' : 'rgba(30,30,30,0.85)',
                            color: muted,
                          }}
                        >
                          {g.items[0]?.content}
                        </span>
                      </div>
                    ) : (
                    <div className={`flex ${isMe ? 'justify-end' : 'justify-start'} gap-2 mb-0.5`}>
                      {showAuthor && !isMe && (
                        <button
                          type="button"
                          className="self-end mb-1 flex-shrink-0 rounded-full p-0 border-0 bg-transparent"
                          aria-label={`Contato ${nome}`}
                          onClick={(e) => abrirCartaoContato(g.senderId, e.currentTarget)}
                        >
                          <Avatar
                            nome={nome}
                            logo={membro?.logo_url}
                            size={28}
                            roleCor={membro?.roleCor}
                            roleNome={membro?.roleNome}
                            isOwner={membro?.isOwner}
                            accentColor={authorColor}
                            surfaceColor={isLight ? '#EDEDED' : '#0A0A0A'}
                          />
                        </button>
                      )}
                      <div className="max-w-[65%] min-w-[80px]">
                        {showAuthor && (
                          <button
                            type="button"
                            className={`text-[12px] font-semibold mb-0.5 hover:underline ${
                              isMe ? 'mr-1 text-right w-full' : 'ml-1'
                            }`}
                            style={{
                              color: isMe ? muted : authorColor,
                              background: 'transparent',
                              border: 'none',
                              padding: 0,
                              display: 'block',
                            }}
                            onClick={(e) => {
                              if (isMe) return
                              abrirCartaoContato(g.senderId, e.currentTarget)
                            }}
                          >
                            {nome}
                          </button>
                        )}
                        {g.items.map((m, idx) => {
                          const first = idx === 0
                          const lida = isMe && mensagemLidaPorOutros(m, active.members)
                          return (
                            <div
                              key={m.id}
                              className="relative px-2.5 pt-1.5 pb-1 mb-0.5 text-[14.5px] leading-snug shadow-sm"
                              style={{
                                background: isMe ? myBubble : otherBubble,
                                color: text,
                                borderRadius: isMe
                                  ? first
                                    ? '10px 10px 2px 10px'
                                    : '10px 4px 2px 10px'
                                  : first
                                    ? '10px 10px 10px 2px'
                                    : '4px 10px 10px 2px',
                                border: `1px solid ${isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.04)'}`,
                              }}
                            >
                              {m.content &&
                                !(
                                  m.attachments?.length &&
                                  m.content.startsWith('📎 ') &&
                                  !m.content.includes('\n')
                                ) && (
                                  <span className="whitespace-pre-wrap break-words pr-12">
                                    {m.content}
                                  </span>
                                )}
                              {!!m.attachments?.length && (
                                <ChatAttachmentBubble
                                  attachments={m.attachments.map((a) => ({
                                    id: a.id,
                                    name: a.name,
                                    mime: a.mime,
                                    size: a.size,
                                    path: a.path,
                                    kind: a.kind as AnexoMeta['kind'],
                                    url: a.url,
                                    previewUrl: a.previewUrl,
                                  }))}
                                  isLight={isLight}
                                />
                              )}
                              <span
                                className="absolute bottom-1 right-2 inline-flex items-center gap-0.5 text-[10px]"
                                style={{ color: muted }}
                              >
                                {formatarHora(m.created_at)}
                                {isMe &&
                                  (lida ? (
                                    <CheckCheck size={14} style={{ color: '#D4AF37' }} />
                                  ) : (
                                    <Check size={14} />
                                  ))}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                    )}
                  </div>
                )
              })}
            </div>

            {novasAbaixo > 0 && (
              <button
                type="button"
                onClick={() => {
                  const el = scrollRef.current
                  if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
                  setNovasAbaixo(0)
                  setAtBottom(true)
                }}
                className="absolute bottom-3 right-4 z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold shadow-lg"
                style={{ background: '#D4AF37', color: '#1A1A1A' }}
              >
                <ChevronDown size={14} />
                {novasAbaixo}
              </button>
            )}
          </div>

          {/* Composer — fixo no rodapé (safe-area + teclado virtual em mobile) */}
          <div
            className={[
              'flex-shrink-0 px-2 pt-2',
              isMobile && mobileShowChat ? 'sticky bottom-0 z-20' : '',
            ].join(' ')}
            style={{
              background: panelBg,
              borderTop: `1px solid ${border}`,
              paddingBottom: isMobile && mobileShowChat ? composerSafePad : 8,
            }}
          >
            {erro && (
              <div
                className="flex items-start gap-2 mb-2 px-3 py-2 rounded-xl text-xs"
                style={{
                  background: 'rgba(239,68,68,0.1)',
                  border: '1px solid rgba(239,68,68,0.3)',
                  color: '#F87171',
                }}
              >
                <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
                <span className="flex-1">{erro}</span>
                <button type="button" onClick={() => setErro(null)} aria-label="Fechar">
                  <X size={14} />
                </button>
              </div>
            )}
            {active?.fechado &&
              !active.members.some((m) => m.user_id === meId && m.role === 'admin') && (
                <div
                  className="mb-2 px-3 py-2 rounded-xl text-xs text-center"
                  style={{ color: muted, border: `1px solid ${border}` }}
                >
                  Grupo fechado — só administradores podem enviar mensagens.
                </div>
              )}
            {anexos.erros.length > 0 && (
              <div className="mb-2 text-[11px]" style={{ color: '#F87171' }}>
                {anexos.erros.join(' · ')}
              </div>
            )}
            <AttachmentChips
              items={anexos.pending}
              onRemove={anexos.remove}
              isLight={isLight}
            />
            {peerTypingName && (
              <div className="px-2 pb-1 text-[11px]" style={{ color: muted }}>
                {peerTypingName} está digitando…
              </div>
            )}
            <form
              onSubmit={enviar}
              className="flex items-end gap-1.5"
              data-testid="chat-interno-composer"
            >
              <input
                ref={anexos.inputRef}
                type="file"
                multiple
                accept={ACCEPT_ATTR}
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || [])
                  if (files.length) void anexos.addFiles(files)
                  e.target.value = ''
                }}
              />
              <IconBtn label="Anexar" muted={muted} onClick={() => anexos.openPicker()}>
                <Paperclip size={20} />
              </IconBtn>
              <div className="relative">
                <IconBtn
                  label="Emoji"
                  muted={muted}
                  onClick={() => setEmojiAberto((v) => !v)}
                >
                  <Smile size={20} />
                </IconBtn>
                <EmojiPicker
                  open={emojiAberto}
                  onClose={() => setEmojiAberto(false)}
                  onPick={inserirEmoji}
                  isLight={isLight}
                  border={border}
                  surface={surface}
                  text={text}
                />
              </div>
              <textarea
                ref={inputRef}
                data-tour="chat-input"
                value={input}
                onChange={(e) => onInputChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void enviar()
                  }
                }}
                placeholder={
                  active?.fechado &&
                  !active.members.some((m) => m.user_id === meId && m.role === 'admin')
                    ? 'Grupo fechado'
                    : 'Digite uma mensagem ou solte arquivos'
                }
                disabled={
                  enviando ||
                  Boolean(
                    active?.fechado &&
                      !active.members.some((m) => m.user_id === meId && m.role === 'admin')
                  )
                }
                rows={1}
                className="flex-1 px-3 py-2.5 text-sm rounded-xl outline-none resize-none max-h-[120px]"
                style={{
                  background: surface,
                  color: text,
                  border: `1px solid ${border}`,
                  minHeight: 44,
                }}
                spellCheck
              />
              <button
                type="submit"
                disabled={(!input.trim() && !anexos.pending.length) || enviando}
                aria-label="Enviar"
                className="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 disabled:opacity-40"
                style={{ background: '#D4AF37', color: '#1A1A1A' }}
              >
                {enviando ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              </button>
            </form>
          </div>
        </>
      )}
      </div>
    </FileDropZone>
  )

  const infoPainel =
    infoOpen && active && meId && officeId ? (
      <ConversaInfoPainel
        active={active}
        meId={meId}
        team={team}
        officeId={officeId}
        supabase={supabase}
        isLight={isLight}
        text={text}
        muted={muted}
        border={border}
        panelBg={panelBg}
        surface={surface}
        surfaceAlt={surfaceAlt}
        onClose={() => setInfoOpen(false)}
        onRefresh={async () => {
          if (meId && officeId) {
            const lista = await recarregarConversas(meId, officeId, team)
            if (activeId) {
              const conv = lista.find((c) => c.id === activeId)
              await carregarMensagens(activeId, ocultaEmDe(conv))
            }
          }
        }}
        onLeftOrDeleted={() => {
          setInfoOpen(false)
          setActiveId(null)
          setMobileShowChat(false)
          setMsgs([])
          if (meId && officeId) void recarregarConversas(meId, officeId, team)
        }}
        onOpenMember={(userId, el) => abrirCartaoContato(userId, el)}
        nomeExibir={(userId, fallback) =>
          nomeRemetente(userId, fallback ?? null, userId === meId)
        }
        cargoDe={cargoDe}
      />
    ) : null

  return (
    <PageContainer
      variant="app"
      hideBack
      className="marple-chat-page !px-0 md:!px-2 !pb-0 flex-1 min-h-0 h-full max-h-full"
      contentClassName="flex flex-row min-h-0 overflow-hidden flex-1 h-full max-h-full"
    >
      <div
        className="relative flex flex-row w-full flex-1 min-h-0 h-full max-h-full overflow-hidden md:rounded-xl"
        style={{ background: surfaceAlt }}
      >
        {listaColuna}
        {conversaPainel}
        {infoPainel}
        {ctxMenu && (
          <button
            type="button"
            className="fixed inset-0 z-40"
            aria-label="Fechar menu"
            onClick={() => {
              setCtxMenu(null)
              setSilencioMenuId(null)
            }}
          />
        )}
      </div>
      {contatoAberto && (
        <ContactCard
          member={contatoAberto}
          meId={meId}
          isMobile={isMobile}
          isLight={isLight}
          anchorEl={contatoAnchorEl}
          onClose={fecharCartaoContato}
          onConversar={(id) => void conversarPrivadoDoCartao(id)}
          onVerPerfil={verPerfilDoCartao}
          adminActions={adminActionsDoCartao(contatoAberto.id)}
        />
      )}
    </PageContainer>
  )
}
