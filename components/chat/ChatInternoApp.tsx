'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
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
import { GlassCard } from '@/components/GlassCard'
import { useOfficeScope } from '@/components/office/OfficeProvider'
import { carregarMembrosEscritorio } from '@/lib/equipe'
import { nomeExibicao, iniciaisNome } from '@/lib/nome-exibicao'
import {
  agruparMensagens,
  cargoExibicaoMembro,
  conversaVisivelParaMim,
  formatarDataCurta,
  formatarHora,
  iniciais,
  isMensagemSistema,
  mesclarMensagens,
  nomeConversa,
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
  rpcCriarGrupo,
  uploadFotoGrupo,
} from '@/lib/chat-grupos'
import { ConversaInfoPainel } from '@/components/chat/ConversaInfoPainel'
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
import { ContactCard, type ContactCardMember } from '@/components/chat/ContactCard'

type OfficeMemberUI = {
  id: string
  name: string
  cargo: string | null
  roleNome: string | null
  roleCor: string | null
  logo_url: string | null
  email?: string | null
  display_name?: string | null
}

type FiltroLista = 'tudo' | 'nao_lidas' | 'grupos' | 'privadas'
type ErroSupabase = { code?: string; message?: string } | null

const AUTHOR_COLORS = ['#D4AF37', '#5B7C99', '#8B7355', '#6B8E9F', '#A67C52', '#4A6FA5', '#9A7B4F']

function traduzirErro(error: ErroSupabase, fallback: string) {
  if (!error) return fallback
  if (error.code === 'PGRST205' || error.code === '42P01')
    return 'O Chat Interno ainda não está migrado no banco. Aplique a migração 20261210_chat_v2.sql.'
  if (error.code === '42501')
    return 'Sem permissão para esta ação no chat. Verifique as políticas RLS.'
  return error.message ? `${fallback} (${error.message})` : fallback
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

function Avatar({
  nome,
  logo,
  size = 36,
  cor,
}: {
  nome: string | null | undefined
  logo?: string | null
  size?: number
  cor?: string | null
}) {
  const bg = cor || '#D4AF37'
  return (
    <div
      className="rounded-full flex items-center justify-center font-bold flex-shrink-0 overflow-hidden"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.32,
        background: logo ? '#fff' : `linear-gradient(135deg, ${bg}, #B8941F)`,
        color: '#000',
        border: logo ? '1px solid rgba(212,175,55,0.25)' : 'none',
      }}
    >
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt={nome || ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        iniciaisNome(nome || '') || iniciais(nome)
      )}
    </div>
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
  const { currentOffice, officeIds } = useOfficeScope()
  const { openMemberProfile } = useMembroPerfil()
  const searchParams = useSearchParams()
  const router = useRouter()
  const paraId = searchParams.get('para')
  const conversaParam = searchParams.get('conversa')

  const supabase = useMemo(
    () =>
      createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      ),
    []
  )

  const [isLight, setIsLight] = useState(false)
  const [loading, setLoading] = useState(true)
  const [meId, setMeId] = useState<string | null>(null)
  const [meName, setMeName] = useState('')
  const [officeId, setOfficeId] = useState<string | null>(null)
  const [team, setTeam] = useState<OfficeMemberUI[]>([])
  const [conversas, setConversas] = useState<ConversationWithDetails[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [msgs, setMsgs] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<FiltroLista>('tudo')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const anexos = useFileAttachments()
  const [infoOpen, setInfoOpen] = useState(false)
  const [novaAberta, setNovaAberta] = useState(false)
  const [menuMaisAberto, setMenuMaisAberto] = useState(false)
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
  const [contatoAnchor, setContatoAnchor] = useState<DOMRect | null>(null)
  const [ctxMenu, setCtxMenu] = useState<{ id: string; x: number; y: number } | null>(null)
  const [menuConversaAberto, setMenuConversaAberto] = useState(false)
  const grupoFotoRef = useRef<HTMLInputElement>(null)

  const { isMobile, composerSafePad } = useChatLayoutMobile()

  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const meIdRef = useRef<string | null>(null)
  const activeIdRef = useRef<string | null>(null)
  const atBottomRef = useRef(true)
  const paraProcessado = useRef<string | null>(null)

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
      return (
        cargoExibicaoMembro({
          roleNome: t?.roleNome,
          membershipRole: t?.cargo,
          legacyRole: fallback,
          isDono: t?.cargo === 'dono' || t?.cargo === 'owner',
        }) || fallback || ''
      )
    },
    [team]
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
        const [{ data: laws }, { data: profiles }] = await Promise.all([
          supabase
            .from('lawyers')
            .select('id, name, email, logo_url, selfie_url, office_name, office_role')
            .in('id', missingIds),
          supabase.from('profiles').select('id, nome').in('id', missingIds),
        ])
        const profileById = new Map<string, string>()
        for (const p of profiles || []) {
          if (p?.id && p?.nome) profileById.set(p.id as string, String(p.nome))
        }
        for (const l of laws || []) {
          const nome = nomeExibicao({
            name: l.name,
            email: l.email,
            office_name: l.office_name,
            profile_nome: profileById.get(l.id as string) || null,
          })
          teamMap.set(l.id as string, {
            id: l.id as string,
            name: nome,
            cargo: (l.office_role as string) || null,
            roleNome: cargoExibicaoMembro({ membershipRole: l.office_role as string }) || null,
            roleCor: null,
            logo_url: (l.selfie_url as string) || (l.logo_url as string) || null,
            email: (l.email as string) || null,
            display_name: null,
          })
        }
      }

      const map = new Map<string, ConvMember[]>()
      for (const row of data || []) {
        const t = teamMap.get(row.user_id as string)
        const list = map.get(row.conversation_id as string) || []
        list.push({
          user_id: row.user_id as string,
          name: t?.name || null,
          cargo: cargoExibicaoMembro({
            roleNome: t?.roleNome,
            membershipRole: t?.cargo,
          }) || null,
          logo_url: t?.logo_url || null,
          role: ((row.role as ChatMemberRole | null) || 'member') as ChatMemberRole,
          joined_at: (row.joined_at as string | null) || null,
        })
        map.set(row.conversation_id as string, list)
      }
      return map
    },
    [supabase]
  )

  const recarregarConversas = useCallback(
    async (userId: string, oid: string, teamList: OfficeMemberUI[]) => {
      const teamMap = new Map(teamList.map((t) => [t.id, t]))
      const { data: convs, error } = await supabase
        .from('chat_conversations')
        .select('*')
        .eq('office_id', oid)
        .order('updated_at', { ascending: false })

      if (error) {
        setErro(traduzirErro(error, 'Não foi possível carregar as conversas.'))
        return [] as ConversationWithDetails[]
      }

      const lista = (convs || []) as ChatConversation[]
      const ids = lista.map((c) => c.id)
      const prefsPromise = ids.length
        ? supabase
            .from('chat_user_prefs')
            .select('conversation_id, user_id, hidden_at, muted')
            .eq('user_id', userId)
            .in('conversation_id', ids)
        : Promise.resolve({ data: [] as ChatUserPrefs[], error: null })

      const [membersMap, unreadRows, prefsRes] = await Promise.all([
        carregarMembrosConv(ids, teamMap),
        supabase.rpc('chat_unread_per_conv'),
        prefsPromise,
      ])

      // Se a migration de prefs ainda não foi aplicada, segue sem hide/mute
      if (prefsRes && 'error' in prefsRes && prefsRes.error) {
        // ignora PGRST205/42P01
      }

      // Incorpora membros descobertos nas conversas à equipe local (lista privada)
      if (teamMap.size > teamList.length) {
        const merged = Array.from(teamMap.values())
        setTeam(merged)
      }

      const unreadMap = new Map<string, number>()
      for (const row of (unreadRows.data || []) as { conversation_id: string; unread_count: number }[]) {
        unreadMap.set(row.conversation_id, Number(row.unread_count) || 0)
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
          return {
            ...c,
            members,
            unreadCount: unreadMap.get(c.id) || 0,
            muted: Boolean(pref?.muted),
            hidden_at: pref?.hidden_at || null,
          }
        })
        .filter((c) => c.members.some((m) => m.user_id === userId) || c.type === 'general')
        .filter((c) => conversaVisivelParaMim(c))

      detalhadas.sort((a, b) => {
        if (a.type === 'general' && b.type !== 'general') return -1
        if (b.type === 'general' && a.type !== 'general') return 1
        const ta = a.last_message_at || a.updated_at
        const tb = b.last_message_at || b.updated_at
        return tb.localeCompare(ta)
      })

      setConversas(detalhadas)
      return detalhadas
    },
    [supabase, carregarMembrosConv]
  )

  const marcarLida = useCallback(
    async (conversationId: string, userId: string) => {
      const agora = new Date().toISOString()
      await supabase.from('chat_reads').upsert(
        {
          conversation_id: conversationId,
          user_id: userId,
          last_read_at: agora,
        },
        { onConflict: 'conversation_id,user_id' }
      )
      setConversas((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c))
      )
    },
    [supabase]
  )

  const carregarLeituras = useCallback(
    async (conversationId: string) => {
      const { data } = await supabase
        .from('chat_reads')
        .select('user_id, last_read_at')
        .eq('conversation_id', conversationId)
      const map: Record<string, string> = {}
      for (const row of data || []) {
        map[row.user_id as string] = row.last_read_at as string
      }
      setPeerReads(map)
    },
    [supabase]
  )

  const carregarMensagens = useCallback(
    async (conversationId: string) => {
      const { data, error } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true })
        .limit(300)
      if (error) {
        setErro(traduzirErro(error, 'Não foi possível carregar as mensagens.'))
        return
      }
      const lista = ((data as ChatMessage[]) || []).slice()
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

      const { data: criada, error } = await supabase
        .from('chat_conversations')
        .insert({
          office_id: oid,
          type: 'private',
          name: null,
          created_by: userId,
        })
        .select()
        .single()

      if (error || !criada) {
        setErro(traduzirErro(error, 'Não foi possível abrir a conversa privada.'))
        return null
      }

      const { error: memErr } = await supabase.from('chat_conversation_members').insert([
        { conversation_id: criada.id, user_id: userId },
        { conversation_id: criada.id, user_id: outroId },
      ])
      if (memErr) {
        setErro(traduzirErro(memErr, 'Não foi possível adicionar participantes.'))
        return null
      }

      await recarregarConversas(userId, oid, teamList)
      setActiveId(criada.id as string)
      setMobileShowChat(true)
      setInfoOpen(false)
      return criada.id as string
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
        // Fallback sem RPC (migration ainda não aplicada): insert direto
        if (error && (error.code === 'PGRST202' || String(error.message || '').includes('chat_create_group'))) {
          const { data: criada, error: insErr } = await supabase
            .from('chat_conversations')
            .insert({
              office_id: officeId,
              type: 'group',
              name: nome,
              description: grupoDesc.trim() || null,
              photo_url: photoUrl,
              created_by: meId,
            })
            .select()
            .single()
          if (insErr || !criada) {
            setErroGrupo(erroChatGrupo(insErr, 'Não foi possível criar o grupo.'))
            return
          }
          const membros = Array.from(new Set([meId, ...grupoMembros]))
          const { error: memErr } = await supabase.from('chat_conversation_members').insert(
            membros.map((user_id) => ({
              conversation_id: criada.id,
              user_id,
              role: user_id === meId ? 'admin' : 'member',
            }))
          )
          if (memErr) {
            setErroGrupo(erroChatGrupo(memErr, 'Grupo criado, mas falhou ao adicionar membros.'))
            return
          }
          await supabase.from('chat_messages').insert({
            conversation_id: criada.id,
            sender_id: meId,
            sender_name: meName,
            content: `${meName} criou o grupo`,
            message_type: 'system',
          })
          await recarregarConversas(meId, officeId, team)
          setActiveId(criada.id as string)
        } else {
          setErroGrupo(erroChatGrupo(error, 'Não foi possível criar o grupo.'))
          return
        }
      } else {
        await recarregarConversas(meId, officeId, team)
        setActiveId(id)
      }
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
    meName,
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
      if (!confirm('Apagar esta conversa só da sua lista? As outras pessoas continuam vendo.')) return
      const { error } = await rpcApagarConversa(supabase, conversationId)
      if (error) {
        // Fallback direto na tabela de prefs
        const { error: upErr } = await supabase.from('chat_user_prefs').upsert(
          {
            conversation_id: conversationId,
            user_id: meId,
            hidden_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'conversation_id,user_id' }
        )
        if (upErr) {
          setErro(erroChatGrupo(error, 'Não foi possível apagar a conversa.'))
          return
        }
      }
      setCtxMenu(null)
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

  // Bootstrap
  useEffect(() => {
    let cancelado = false
    async function init() {
      setLoading(true)
      setErro(null)
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser()
      if (cancelado) return
      if (authError || !user) {
        setErro('Sua sessão expirou. Entre novamente.')
        setLoading(false)
        return
      }

      const { data: lawyer } = await supabase
        .from('lawyers')
        .select('id, name, email, office_id, office_name, office_role, logo_url')
        .eq('id', user.id)
        .maybeSingle()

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
        setLoading(false)
        return
      }

      // Inclui filiais (sub-escritórios) dos IDs do escopo
      const { data: childOffices } = await supabase
        .from('offices')
        .select('id')
        .in('parent_office_id', scopeIds)
      for (const c of childOffices || []) {
        if (c?.id && !scopeIds.includes(c.id as string)) scopeIds.push(c.id as string)
      }
      scopeIds = Array.from(new Set(scopeIds))

      const oid: string =
        currentOffice?.id || scopeIds[0] || (lawyer?.office_id as string | undefined) || ''
      if (!oid) {
        setMeId(user.id)
        meIdRef.current = user.id
        setLoading(false)
        return
      }

      // Mesma fonte de membros que Minha Equipe (+ sub-escritórios)
      const membros = await carregarMembrosEscritorio(supabase, user.id, scopeIds)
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
      const logoById = new Map((logos || []).map((l) => [l.id, l]))

      const profileNomeById = new Map<string, string>()
      if (ids.length > 0) {
        const { data: profiles, error: profilesErr } = await supabase
          .from('profiles')
          .select('id, nome')
          .in('id', ids)
        if (!profilesErr) {
          for (const p of profiles || []) {
            if (p?.id && p?.nome) profileNomeById.set(p.id as string, String(p.nome))
          }
        }
      }

      // Reforço: cargos reais de office_members + office_roles do escopo
      const { data: memRows } = await supabase
        .from('office_members')
        .select('lawyer_id, role, role_id, display_name, office_id')
        .in('office_id', scopeIds)
      const roleIds = Array.from(
        new Set((memRows || []).map((m) => m.role_id as string | null).filter(Boolean))
      ) as string[]
      const rolesById = new Map<string, { nome: string; cor: string }>()
      if (roleIds.length > 0) {
        const { data: roleRows } = await supabase
          .from('office_roles')
          .select('id, nome, cor')
          .in('id', roleIds)
        for (const r of roleRows || []) {
          rolesById.set(r.id as string, { nome: r.nome as string, cor: r.cor as string })
        }
      }
      // Preferência: membership do escritório atual; senão qualquer do escopo
      const memById = new Map<
        string,
        { lawyer_id: string; role: string | null; role_id: string | null; display_name: string | null; office_id: string }
      >()
      for (const m of memRows || []) {
        const lid = m.lawyer_id as string
        const row = {
          lawyer_id: lid,
          role: (m.role as string) || null,
          role_id: (m.role_id as string) || null,
          display_name: (m.display_name as string) || null,
          office_id: m.office_id as string,
        }
        if (!memById.has(lid) || m.office_id === oid) memById.set(lid, row)
      }

      const officeNomeExibicao = currentOffice?.nome || lawyer?.office_name || null
      const meta = user.user_metadata || {}
      const meuFullName =
        (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
        (typeof meta.name === 'string' && meta.name.trim()) ||
        null

      const teamList: OfficeMemberUI[] = membros.map((m) => {
        const extra = logoById.get(m.id)
        const mem = memById.get(m.id)
        const role = mem?.role_id ? rolesById.get(mem.role_id as string) : undefined
        const membershipRole = (mem?.role as string) || m.office_role
        const roleNome = cargoExibicaoMembro({
          roleNome: role?.nome || m.role_nome,
          membershipRole,
          isDono: membershipRole === 'dono' || membershipRole === 'owner',
        })
        const nomeReal = nomeExibicao({
          display_name: mem?.display_name || m.display_name,
          name: extra?.name || m.name,
          email: extra?.email,
          office_name: officeNomeExibicao,
          profile_nome: profileNomeById.get(m.id) || null,
          full_name: m.id === user.id ? meuFullName : null,
        })
        return {
          id: m.id,
          name: nomeReal,
          cargo: mem?.role || m.office_role || null,
          roleNome: roleNome || null,
          roleCor: role?.cor || m.role_cor || null,
          logo_url: extra?.selfie_url || extra?.logo_url || null,
          email: extra?.email || null,
          display_name: mem?.display_name || m.display_name || null,
        }
      })

      const eu = teamList.find((t) => t.id === user.id)
      const meuNome =
        eu?.name ||
        nomeExibicao({
          name: lawyer?.name,
          email: lawyer?.email,
          office_name: lawyer?.office_name,
          full_name: meuFullName,
        })

      if (cancelado) return
      setMeId(user.id)
      meIdRef.current = user.id
      setMeName(meuNome)
      setOfficeId(oid)
      setTeam(teamList)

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
      setLoading(false)
    }

    void init()
    return () => {
      cancelado = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentOffice?.id, officeIds.join(',')])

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
    void carregarMensagens(activeId)
    void carregarLeituras(activeId)
    void marcarLida(activeId, meId)
    void supabase.rpc('notifications_mark_chat_read', {
      p_conversation_id: activeId,
    })
    setConversaAtivaAtual(activeId)
    setNovasAbaixo(0)
    const stop = iniciarPresencaConversa(supabase, meId, activeId)
    return () => {
      stop()
      setConversaAtivaAtual(null)
    }
  }, [activeId, meId, carregarMensagens, carregarLeituras, marcarLida, supabase])

  useEffect(() => {
    if (!meId || !officeId) return
    const channel = supabase
      .channel(`chat_v2_${officeId}_${meId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages' },
        (payload) => {
          const msg = payload.new as ChatMessage
          const isSystem = isMensagemSistema(msg)
          // Conversa ocultada: nova mensagem deve trazê-la de volta
          setConversas((prev) => {
            if (!prev.some((c) => c.id === msg.conversation_id) && meIdRef.current && officeId) {
              void recarregarConversas(meIdRef.current, officeId, team)
            }
            return prev
          })
          if (msg.conversation_id === activeIdRef.current) {
            setMsgs((prev) => mesclarMensagens(prev, [msg]))
            if (!isSystem && msg.sender_id !== meIdRef.current && meIdRef.current) {
              if (atBottomRef.current) {
                void marcarLida(msg.conversation_id, meIdRef.current)
              } else {
                setNovasAbaixo((n) => n + 1)
              }
            }
          } else if (!isSystem && msg.sender_id !== meIdRef.current) {
            setConversas((prev) =>
              prev.map((c) =>
                c.id === msg.conversation_id
                  ? {
                      ...c,
                      unreadCount: c.unreadCount + 1,
                      last_message_content: msg.content,
                      last_message_sender: msg.sender_name,
                      last_message_at: msg.created_at,
                      updated_at: msg.created_at,
                      hidden_at: null,
                    }
                  : c
              )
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
                      hidden_at: null,
                    }
                  : c
              )
              .sort((a, b) => {
                if (a.type === 'general' && b.type !== 'general') return -1
                if (b.type === 'general' && a.type !== 'general') return 1
                return (b.last_message_at || b.updated_at).localeCompare(
                  a.last_message_at || a.updated_at
                )
              })
          )
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'chat_conversations' },
        () => {
          if (meIdRef.current && officeId) {
            void recarregarConversas(meIdRef.current, officeId, team)
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'chat_reads' },
        (payload) => {
          const row = payload.new as { conversation_id?: string; user_id?: string; last_read_at?: string }
          if (row?.conversation_id === activeIdRef.current && row.user_id && row.last_read_at) {
            setPeerReads((prev) => ({ ...prev, [row.user_id!]: row.last_read_at! }))
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [meId, officeId, supabase, marcarLida, recarregarConversas, team])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onScroll = () => {
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80
      setAtBottom(nearBottom)
      if (nearBottom) {
        setNovasAbaixo(0)
        if (activeIdRef.current && meIdRef.current) {
          void marcarLida(activeIdRef.current, meIdRef.current)
        }
      }
    }
    onScroll()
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

  async function enviar(e?: React.FormEvent) {
    e?.preventDefault()
    const texto = input.trim()
    const temAnexos = anexos.pending.length > 0
    if ((!texto && !temAnexos) || enviando || !meId || !activeId) return
    if (!officeId && temAnexos) {
      setErro('Selecione um escritório para enviar anexos.')
      return
    }
    setEnviando(true)
    setErro(null)
    setInput('')

    let attachments: AnexoMeta[] = []
    try {
      if (temAnexos && officeId) {
        attachments = await anexos.uploadAll({
          supabase,
          officeId,
          contexto: 'chat',
          refId: activeId,
        })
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

    let { data, error } = await supabase
      .from('chat_messages')
      .insert(payload)
      .select()
      .single()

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
      data = retry.data
      error = retry.error
    }

    setEnviando(false)
    if (error) {
      setErro(traduzirErro(error, 'Não foi possível enviar a mensagem.'))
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
      name: nome,
      cargo: cargoDe(userId, t?.roleNome || convM?.cargo) || t?.roleNome || convM?.cargo || null,
      email: t?.email || null,
      logo_url: t?.logo_url || convM?.logo_url || null,
      roleCor: t?.roleCor || null,
    }
  }

  function abrirCartaoContato(userId: string, anchorEl?: HTMLElement | null) {
    if (!userId) return
    const card = membroParaCartao(userId)
    if (!card) return
    setContatoAnchor(anchorEl?.getBoundingClientRect?.() || null)
    setContatoAberto(card)
  }

  function fecharCartaoContato() {
    setContatoAberto(null)
    setContatoAnchor(null)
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

  function selecionarConversa(id: string) {
    setActiveId(id)
    setMobileShowChat(true)
    setInfoOpen(false)
    setMostrarBuscaConversa(false)
    setBuscaNaConversa('')
  }

  function nomeRemetente(senderId: string, senderName: string | null, isMe: boolean): string {
    const membro = team.find((t) => t.id === senderId)
    const officeNome = currentOffice?.nome || null
    if (membro?.name && !pareceNomeEscritorioLocal(membro.name, officeNome)) return membro.name
    if (isMe && meName && !pareceNomeEscritorioLocal(meName, officeNome)) return meName
    if (senderName && !pareceNomeEscritorioLocal(senderName, officeNome)) return senderName
    return nomeExibicao({
      name: membro?.name || senderName,
      email: membro?.email,
      office_name: officeNome,
    })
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
  const conversasFiltradas = conversas.filter((c) => {
    if (filtro === 'nao_lidas' && c.unreadCount <= 0) return false
    if (filtro === 'grupos' && c.type !== 'group' && c.type !== 'general') return false
    if (filtro === 'privadas' && c.type !== 'private') return false
    if (!buscaNorm) return true
    const nome = nomeConversa(c, c.members, meId || '')
    const last = c.last_message_content || ''
    return nome.toLowerCase().includes(buscaNorm) || last.toLowerCase().includes(buscaNorm)
  })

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
      return cargoDe(outro?.user_id || '', outro?.cargo) || 'Conversa privada'
    }
    const n = active.members.length || team.length
    return `${n} participante${n === 1 ? '' : 's'}`
  })()

  const activeAvatar = (() => {
    if (!active) return { nome: '', logo: null as string | null, cor: '#D4AF37' }
    if (active.type === 'private') {
      const outro = active.members.find((m) => m.user_id !== meId)
      const t = team.find((x) => x.id === outro?.user_id)
      return { nome: activeNome, logo: t?.logo_url || outro?.logo_url || null, cor: t?.roleCor || '#D4AF37' }
    }
    return {
      nome: activeNome,
      logo: active.photo_url || null,
      cor: '#D4AF37',
    }
  })()

  const chips: { id: FiltroLista; label: string }[] = [
    { id: 'tudo', label: 'Tudo' },
    { id: 'nao_lidas', label: 'Não lidas' },
    { id: 'grupos', label: 'Grupos' },
    { id: 'privadas', label: 'Privadas' },
  ]

  if (loading) {
    return (
      <PageContainer variant="app" hideBack>
        <div className="flex-1 flex items-center justify-center">
          <div
            className="w-8 h-8 rounded-full border-2 animate-spin"
            style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
          />
        </div>
      </PageContainer>
    )
  }

  if (!officeId) {
    return (
      <PageContainer hideBack>
        <GlassCard intensity={0.3} style={{ padding: 48, textAlign: 'center', maxWidth: 480 }}>
          <MessageSquare size={40} color="#333" className="mx-auto mb-4" />
          <h2 className="text-xl font-bold mb-2" style={{ color: text }}>
            Chat Interno
          </h2>
          <p className="mb-4" style={{ color: muted }}>
            {erro || 'Selecione um escritório no topo para usar o chat da equipe.'}
          </p>
          <a href="/equipe" className="btn-gold px-5 py-2.5 rounded-xl text-sm inline-block">
            Ir para Minha Equipe →
          </a>
        </GlassCard>
      </PageContainer>
    )
  }

  const listaColuna = (
    <div
      className={[
        'flex flex-col min-h-0 h-full',
        'w-full md:w-[380px] md:flex-shrink-0 md:border-r',
        mobileShowChat ? 'hidden md:flex' : 'flex max-md:absolute max-md:inset-0 max-md:z-0',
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
        <IconBtn
          label="Nova conversa"
          muted={muted}
          onClick={() => {
            setNovaAberta((v) => !v)
            setCriandoGrupo(false)
            setErroGrupo(null)
            setBuscaPrivada('')
            setMenuMaisAberto(false)
          }}
        >
          <Plus size={18} />
        </IconBtn>
        <div className="relative">
          <IconBtn
            label="Mais opções"
            muted={muted}
            onClick={() => setMenuMaisAberto((v) => !v)}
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
              <button
                type="button"
                className="w-full text-left px-3 py-2 text-sm hover:bg-black/5"
                style={{ color: text }}
                onClick={() => {
                  setMenuMaisAberto(false)
                  setNovaAberta(true)
                  setCriandoGrupo(true)
                  resetWizardGrupo()
                  setBuscaPrivada('')
                }}
              >
                Novo grupo
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Busca */}
      <div className="px-3 pt-2 flex-shrink-0">
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: muted }} />
          <input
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
              {criandoGrupo ? 'NOVO GRUPO' : 'INICIAR PRIVADA'}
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
              {criandoGrupo ? 'Privada' : 'Grupo'}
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
                        <Avatar nome={m.name} logo={m.logo_url} size={28} cor={m.roleCor} />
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
                    <Avatar nome={m.name} logo={m.logo_url} size={28} cor={m.roleCor} />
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
        {conversasFiltradas.length === 0 && (
          <p className="text-xs text-center px-4 py-8" style={{ color: muted }}>
            Nenhuma conversa encontrada.
          </p>
        )}
        {conversasFiltradas.map((c) => {
          const nome = nomeConversa(c, c.members, meId || '')
          const ativo = c.id === activeId
          const outro =
            c.type === 'private' ? c.members.find((m) => m.user_id !== meId) : null
          const logo =
            c.type === 'group' || c.type === 'general'
              ? c.photo_url || null
              : outro?.logo_url || c.members.find((m) => m.user_id !== meId)?.logo_url
          const lastMine =
            !!c.last_message_sender &&
            (c.last_message_sender === meName ||
              team.find((t) => t.id === meId)?.name === c.last_message_sender)

          return (
            <button
              key={c.id}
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
                cor={c.type === 'general' ? '#D4AF37' : team.find((t) => t.id === outro?.user_id)?.roleCor}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[15px] font-semibold truncate flex-1" style={{ color: text }}>
                    {c.type === 'general' ? c.name || 'Geral do escritório' : nome}
                    {c.muted && (
                      <BellOff size={12} className="inline ml-1 opacity-70" style={{ color: muted }} />
                    )}
                  </span>
                  {c.last_message_at && (
                    <span className="text-[11px] flex-shrink-0" style={{ color: c.unreadCount ? '#D4AF37' : muted }}>
                      {formatarDataCurta(c.last_message_at)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[13px] truncate flex-1 flex items-center gap-1" style={{ color: muted }}>
                    {lastMine && c.last_message_content && (
                      <CheckCheck size={14} className="flex-shrink-0" style={{ color: '#D4AF37' }} />
                    )}
                    <span className="truncate">{c.last_message_content || 'Sem mensagens'}</span>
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
          className="fixed z-50 min-w-[180px] rounded-xl py-1 shadow-lg"
          style={{
            left: Math.min(ctxMenu.x, typeof window !== 'undefined' ? window.innerWidth - 200 : ctxMenu.x),
            top: Math.min(ctxMenu.y, typeof window !== 'undefined' ? window.innerHeight - 80 : ctxMenu.y),
            background: surface,
            border: `1px solid ${border}`,
          }}
        >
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
            onClick={() => setCtxMenu(null)}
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
          : 'hidden md:flex',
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
            <Avatar nome={activeAvatar.nome} logo={activeAvatar.logo} size={40} cor={activeAvatar.cor} />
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
              {menuConversaAberto && (
                <div
                  className="absolute right-0 top-10 z-30 min-w-[190px] rounded-xl py-1 shadow-lg"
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
                  <button
                    type="button"
                    className="w-full text-left px-3 py-2 text-sm hover:bg-black/5"
                    style={{ color: text }}
                    onClick={() => {
                      setMenuConversaAberto(false)
                      if (activeId) void apagarConversaLocal(activeId)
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
              style={{
                backgroundImage: chatPattern,
                backgroundSize: '24px 24px',
                backgroundColor: surfaceAlt,
              }}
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
                const isMe = g.senderId === meId
                const membro = team.find((t) => t.id === g.senderId)
                const nome = nomeRemetente(g.senderId, g.senderName, isMe)
                const authorColor = corAutor(g.senderId)
                const showAuthor = !isMe && (active.type === 'group' || active.type === 'general')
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
                      {showAuthor && (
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
                            cor={authorColor}
                          />
                        </button>
                      )}
                      <div className="max-w-[65%] min-w-[80px]">
                        {showAuthor && (
                          <button
                            type="button"
                            className="text-[12px] font-semibold mb-0.5 ml-1 hover:underline"
                            style={{
                              color: authorColor,
                              background: 'transparent',
                              border: 'none',
                              padding: 0,
                            }}
                            onClick={(e) => abrirCartaoContato(g.senderId, e.currentTarget)}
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
            <form onSubmit={enviar} className="flex items-end gap-1.5">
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
              <IconBtn label="Emoji" muted={muted} onClick={() => setErro('Seletor de emoji em breve.')}>
                <Smile size={20} />
              </IconBtn>
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void enviar()
                  }
                }}
                placeholder="Digite uma mensagem ou solte arquivos"
                disabled={enviando}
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
          if (meId && officeId) await recarregarConversas(meId, officeId, team)
          if (activeId) await carregarMensagens(activeId)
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
      contentClassName="flex flex-row min-h-0 overflow-hidden"
    >
      <div
        className="relative flex flex-row w-full flex-1 min-h-0 h-full overflow-hidden md:rounded-2xl max-md:min-h-[calc(100dvh-7.5rem)]"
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
            onClick={() => setCtxMenu(null)}
          />
        )}
      </div>
      {contatoAberto && (
        <ContactCard
          member={contatoAberto}
          meId={meId}
          isMobile={isMobile}
          isLight={isLight}
          anchorRect={contatoAnchor}
          onClose={fecharCartaoContato}
          onConversar={(id) => void conversarPrivadoDoCartao(id)}
          onVerPerfil={verPerfilDoCartao}
        />
      )}
    </PageContainer>
  )
}
