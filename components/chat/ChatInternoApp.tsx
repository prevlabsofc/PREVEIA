'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useSearchParams, useRouter } from 'next/navigation'
import {
  MessageSquare,
  Plus,
  Search,
  Send,
  Users,
  PanelRightClose,
  PanelRightOpen,
  AlertCircle,
  X,
  Loader2,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { PageContainer } from '@/components/layout/PageContainer'
import { useOfficeScope } from '@/components/office/OfficeProvider'
import { carregarMembrosEscritorio } from '@/lib/equipe'
import { nomeExibicao, iniciaisNome } from '@/lib/nome-exibicao'
import {
  agruparMensagens,
  formatarDataCurta,
  formatarHora,
  iniciais,
  mesclarMensagens,
  nomeConversa,
  rotuloCargoChat,
  type ChatConversation,
  type ChatMessage,
  type ConvMember,
  type ConversationWithDetails,
} from '@/lib/chat'
import { useMembroPerfil } from '@/components/equipe/MembroPerfilProvider'
import { listarCargosEscritorio, type OfficeRoleRow } from '@/lib/permissions/office-roles'
import {
  iniciarPresencaConversa,
  setConversaAtivaAtual,
} from '@/lib/chat-presence'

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

type ErroSupabase = { code?: string; message?: string } | null

function traduzirErro(error: ErroSupabase, fallback: string) {
  if (!error) return fallback
  if (error.code === 'PGRST205' || error.code === '42P01')
    return 'O Chat Interno ainda não está migrado no banco. Aplique a migração 20261210_chat_v2.sql.'
  if (error.code === '42501')
    return 'Sem permissão para esta ação no chat. Verifique as políticas RLS.'
  return error.message ? `${fallback} (${error.message})` : fallback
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
      className="inline-flex items-center justify-center rounded-full text-[9px] font-bold flex-shrink-0"
      style={{
        minWidth: 18,
        height: 18,
        padding: '0 5px',
        background: '#3B82F6',
        color: '#fff',
        lineHeight: 1,
      }}
    >
      {count > 99 ? '99+' : count}
    </span>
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
  const [officeName, setOfficeName] = useState('')
  const [isDono, setIsDono] = useState(false)
  const [roles, setRoles] = useState<OfficeRoleRow[]>([])
  const [team, setTeam] = useState<OfficeMemberUI[]>([])
  const [conversas, setConversas] = useState<ConversationWithDetails[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [msgs, setMsgs] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [busca, setBusca] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [rightOpen, setRightOpen] = useState(true)
  const [novaAberta, setNovaAberta] = useState(false)
  const [atBottom, setAtBottom] = useState(true)

  const scrollRef = useRef<HTMLDivElement>(null)
  const meIdRef = useRef<string | null>(null)
  const activeIdRef = useRef<string | null>(null)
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

  const text = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#6B6B6B' : '#888'
  const border = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)'
  const surface = isLight ? '#FFFFFF' : 'rgba(255,255,255,0.03)'

  const carregarMembrosConv = useCallback(
    async (convIds: string[], teamMap: Map<string, OfficeMemberUI>) => {
      if (convIds.length === 0) return new Map<string, ConvMember[]>()
      const { data } = await supabase
        .from('chat_conversation_members')
        .select('conversation_id, user_id')
        .in('conversation_id', convIds)
      const map = new Map<string, ConvMember[]>()
      for (const row of data || []) {
        const t = teamMap.get(row.user_id as string)
        const list = map.get(row.conversation_id as string) || []
        list.push({
          user_id: row.user_id as string,
          name: t?.name || null,
          cargo: t?.roleNome || t?.cargo || null,
          logo_url: t?.logo_url || null,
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
      const [membersMap, unreadRows] = await Promise.all([
        carregarMembrosConv(ids, teamMap),
        supabase.rpc('chat_unread_per_conv'),
      ])

      const unreadMap = new Map<string, number>()
      for (const row of (unreadRows.data || []) as { conversation_id: string; unread_count: number }[]) {
        unreadMap.set(row.conversation_id, Number(row.unread_count) || 0)
      }

      // Só conversas em que o usuário é membro (RLS já filtra, reforço local)
      const detalhadas: ConversationWithDetails[] = lista
        .map((c) => {
          const members = membersMap.get(c.id) || []
          return {
            ...c,
            members,
            unreadCount: unreadMap.get(c.id) || 0,
          }
        })
        .filter((c) => c.members.some((m) => m.user_id === userId) || c.type === 'general')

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
      setMsgs((data as ChatMessage[]) || [])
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
      return criada.id as string
    },
    [supabase, recarregarConversas]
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

      const oid = currentOffice?.id || officeIds[0] || lawyer?.office_id || null
      if (!oid) {
        setMeId(user.id)
        meIdRef.current = user.id
        setLoading(false)
        return
      }

      const scopeIds = [oid]
      const membros = await carregarMembrosEscritorio(supabase, user.id, scopeIds)
      const ids = membros.map((m) => m.id)
      const { data: logos } = ids.length
        ? await supabase.from('lawyers').select('id, logo_url, email, name').in('id', ids)
        : { data: [] as { id: string; logo_url: string | null; email: string | null; name: string | null }[] }
      const logoById = new Map((logos || []).map((l) => [l.id, l]))

      const teamList: OfficeMemberUI[] = membros.map((m) => {
        const extra = logoById.get(m.id)
        return {
          id: m.id,
          name:
            m.name ||
            nomeExibicao({
              display_name: m.display_name,
              name: extra?.name,
              email: extra?.email,
              office_name: currentOffice?.nome || lawyer?.office_name,
            }),
          cargo: m.office_role || null,
          roleNome: m.role_nome || null,
          roleCor: m.role_cor || null,
          logo_url: extra?.logo_url || null,
          email: extra?.email || null,
          display_name: m.display_name || null,
        }
      })

      const eu = teamList.find((t) => t.id === user.id)
      const meuNome =
        eu?.name ||
        nomeExibicao({
          name: lawyer?.name,
          email: lawyer?.email,
          office_name: lawyer?.office_name,
        })

      if (cancelado) return
      setMeId(user.id)
      meIdRef.current = user.id
      setMeName(meuNome)
      setOfficeId(oid)
      setOfficeName(currentOffice?.nome || lawyer?.office_name || 'Escritório')
      setIsDono(lawyer?.office_role === 'owner' || lawyer?.office_role === 'dono')
      setTeam(teamList)

      try {
        const cargos = await listarCargosEscritorio(supabase, oid)
        if (!cancelado) setRoles(cargos)
      } catch {
        /* opcional */
      }

      const lista = await recarregarConversas(user.id, oid, teamList)
      if (cancelado) return

      const geral = lista.find((c) => c.type === 'general')
      if (!activeIdRef.current) {
        setActiveId(geral?.id || lista[0]?.id || null)
      }
      setLoading(false)
    }

    void init()
    return () => {
      cancelado = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentOffice?.id, officeIds.join(',')])

  // Deep-link ?para=userId
  useEffect(() => {
    if (!paraId || !meId || !officeId || loading) return
    if (paraProcessado.current === paraId) return
    paraProcessado.current = paraId
    void (async () => {
      await abrirOuCriarPrivada(paraId, meId, officeId, team)
      router.replace('/chat', { scroll: false })
    })()
  }, [paraId, meId, officeId, loading, team, abrirOuCriarPrivada, router])

  // Deep-link ?conversa=conversationId (sininho)
  useEffect(() => {
    if (!conversaParam || loading) return
    if (!conversas.some((c) => c.id === conversaParam)) return
    setActiveId(conversaParam)
    router.replace('/chat', { scroll: false })
  }, [conversaParam, conversas, loading, router])

  // Carregar mensagens + marcar lida + presença (skip notif)
  useEffect(() => {
    if (!activeId || !meId) return
    void carregarMensagens(activeId)
    void marcarLida(activeId, meId)
    // Marca notificações de chat (fallback se trigger ainda não existir)
    void supabase.rpc('notifications_mark_chat_read', {
      p_conversation_id: activeId,
    })
    setConversaAtivaAtual(activeId)
    const stop = iniciarPresencaConversa(supabase, meId, activeId)
    return () => {
      stop()
      setConversaAtivaAtual(null)
    }
  }, [activeId, meId, carregarMensagens, marcarLida, supabase])

  // Realtime
  useEffect(() => {
    if (!meId || !officeId) return
    const channel = supabase
      .channel(`chat_v2_${officeId}_${meId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages' },
        (payload) => {
          const msg = payload.new as ChatMessage
          if (msg.conversation_id === activeIdRef.current) {
            setMsgs((prev) => mesclarMensagens(prev, [msg]))
            if (msg.sender_id !== meIdRef.current && meIdRef.current) {
              void marcarLida(msg.conversation_id, meIdRef.current)
            }
          } else if (msg.sender_id !== meIdRef.current) {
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
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [meId, officeId, supabase, marcarLida, recarregarConversas, team])

  // Scroll
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onScroll = () => {
      setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 80)
    }
    onScroll()
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [activeId, loading])

  useEffect(() => {
    const el = scrollRef.current
    if (el && atBottom) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [msgs, atBottom])

  async function enviar(e?: React.FormEvent) {
    e?.preventDefault()
    const texto = input.trim()
    if (!texto || enviando || !meId || !activeId) return
    setEnviando(true)
    setErro(null)
    setInput('')

    const { data, error } = await supabase
      .from('chat_messages')
      .insert({
        conversation_id: activeId,
        sender_id: meId,
        sender_name: meName,
        content: texto,
      })
      .select()
      .single()

    setEnviando(false)
    if (error) {
      setErro(traduzirErro(error, 'Não foi possível enviar a mensagem.'))
      setInput((prev) => prev || texto)
      return
    }
    if (data) setMsgs((prev) => mesclarMensagens(prev, [data as ChatMessage]))
  }

  function abrirPerfilMembro(userId: string) {
    if (!userId) return
    openMemberProfile(userId)
  }

  const active = conversas.find((c) => c.id === activeId) || null
  const buscaNorm = busca.trim().toLowerCase()
  const conversasFiltradas = conversas.filter((c) => {
    if (!buscaNorm) return true
    const nome = nomeConversa(c, c.members, meId || '')
    const last = c.last_message_content || ''
    return (
      nome.toLowerCase().includes(buscaNorm) || last.toLowerCase().includes(buscaNorm)
    )
  })

  const membrosNova = team.filter((t) => t.id !== meId)
  const grupos = agruparMensagens(msgs)

  if (loading) {
    return (
      <PageContainer variant="app" title={<span className="text-gradient-gold">Chat Interno</span>}>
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
      <PageContainer title={<span className="text-gradient-gold">Chat Interno</span>}>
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

  return (
    <PageContainer
      variant="app"
      title={<span className="text-gradient-gold">Chat Interno</span>}
      subtitle={officeName}
      actions={
        <button
          type="button"
          onClick={() => setRightOpen((v) => !v)}
          className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium"
          style={{ border: `1px solid ${border}`, color: muted }}
          aria-label={rightOpen ? 'Recolher participantes' : 'Mostrar participantes'}
        >
          {rightOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
          Participantes
        </button>
      }
      contentClassName="flex flex-row gap-3 min-h-0"
    >
      {/* ESQUERDA — conversas */}
      <div className="w-[280px] md:w-[300px] flex-shrink-0 min-h-0 flex flex-col">
        <GlassCard
          intensity={0.25}
          style={{ padding: 0, height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
          contentClassName="flex flex-1 flex-col min-h-0 p-3"
        >
          <div className="relative mb-2 flex-shrink-0">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: muted }} />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar conversas..."
              className="input-glass w-full pl-9 pr-3 text-sm"
              style={{ height: 38 }}
            />
          </div>
          <button
            type="button"
            onClick={() => setNovaAberta((v) => !v)}
            className="btn-gold flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm mb-2 flex-shrink-0"
          >
            <Plus size={15} /> Nova conversa
          </button>

          {novaAberta && (
            <div
              className="mb-2 rounded-xl p-2 flex-shrink-0 max-h-40 overflow-y-auto"
              style={{ background: surface, border: `1px solid ${border}` }}
            >
              <div className="text-[10px] font-bold tracking-widest mb-1.5 px-1" style={{ color: muted }}>
                INICIAR PRIVADA
              </div>
              {membrosNova.length === 0 ? (
                <p className="text-xs px-1 py-2" style={{ color: muted }}>
                  Nenhum outro membro no escritório.
                </p>
              ) : (
                membrosNova.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setNovaAberta(false)
                      if (meId && officeId) void abrirOuCriarPrivada(m.id, meId, officeId, team)
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left hover:bg-black/5"
                  >
                    <Avatar nome={m.name} logo={m.logo_url} size={28} cor={m.roleCor} />
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate" style={{ color: text }}>
                        {m.name}
                      </div>
                      {(m.roleNome || m.cargo) && (
                        <div className="text-[10px] truncate" style={{ color: muted }}>
                          {m.roleNome || rotuloCargoChat(m.cargo)}
                        </div>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-0.5 pr-0.5">
            {conversasFiltradas.map((c) => {
              const nome = nomeConversa(c, c.members, meId || '')
              const ativo = c.id === activeId
              const outro =
                c.type === 'private'
                  ? c.members.find((m) => m.user_id !== meId)
                  : null
              const logo =
                c.type === 'general'
                  ? null
                  : outro?.logo_url || c.members.find((m) => m.user_id !== meId)?.logo_url
              const cargo =
                c.type === 'private'
                  ? outro?.cargo
                  : c.type === 'general'
                    ? 'Escritório'
                    : null

              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveId(c.id)}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors"
                  style={{
                    background: ativo
                      ? isLight
                        ? 'rgba(212,175,55,0.12)'
                        : 'rgba(212,175,55,0.1)'
                      : 'transparent',
                    border: ativo ? '1px solid rgba(212,175,55,0.35)' : '1px solid transparent',
                  }}
                >
                  <Avatar
                    nome={nome}
                    logo={logo}
                    size={40}
                    cor={c.type === 'general' ? '#D4AF37' : undefined}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold truncate" style={{ color: text }}>
                        {c.type === 'general' ? c.name || 'Geral do escritório' : nome}
                      </span>
                      <UnreadBadge count={c.unreadCount} />
                    </div>
                    {cargo && (
                      <div className="text-[10px] truncate" style={{ color: '#D4AF37' }}>
                        {c.type === 'general' ? cargo : rotuloCargoChat(cargo) || cargo}
                      </div>
                    )}
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-[11px] truncate flex-1" style={{ color: muted }}>
                        {c.last_message_content || 'Sem mensagens'}
                      </span>
                      {c.last_message_at && (
                        <span className="text-[10px] flex-shrink-0" style={{ color: muted }}>
                          {formatarDataCurta(c.last_message_at)}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </GlassCard>
      </div>

      {/* CENTRO — conversa */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        <GlassCard
          intensity={0.2}
          style={{ padding: 0, flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
          contentClassName="flex-1 flex flex-col min-h-0"
        >
          <div
            className="flex items-center gap-3 px-4 py-3 flex-shrink-0"
            style={{ borderBottom: `1px solid ${border}` }}
          >
            <MessageSquare size={18} color="#D4AF37" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold truncate" style={{ color: text }}>
                {active
                  ? active.type === 'general'
                    ? active.name || 'Geral do escritório'
                    : nomeConversa(active, active.members, meId || '')
                  : 'Selecione uma conversa'}
              </div>
              <div className="text-[10px]" style={{ color: muted }}>
                {active
                  ? `${active.members.length} participante${active.members.length === 1 ? '' : 's'}`
                  : officeName}
              </div>
            </div>
          </div>

          <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3 space-y-1">
            {!active && (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <MessageSquare size={32} color="#333" className="mb-2" />
                <p className="text-sm" style={{ color: muted }}>
                  Escolha uma conversa à esquerda
                </p>
              </div>
            )}
            {active && msgs.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <MessageSquare size={32} color="#333" className="mb-2" />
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
              const nome =
                membro?.name ||
                g.senderName ||
                (isMe ? meName : 'Membro')
              return (
                <div key={g.key}>
                  {g.dayLabel && (
                    <div className="flex items-center justify-center my-3">
                      <span
                        className="text-[10px] font-medium px-3 py-1 rounded-full"
                        style={{
                          background: isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)',
                          color: muted,
                        }}
                      >
                        {g.dayLabel}
                      </span>
                    </div>
                  )}
                  <div className={`flex ${isMe ? 'justify-end' : 'justify-start'} items-end gap-2`}>
                    {!isMe && (
                      <button
                        type="button"
                        onClick={() => abrirPerfilMembro(g.senderId)}
                        className="mb-1"
                        title={nome}
                      >
                        <Avatar nome={nome} logo={membro?.logo_url} size={28} cor={membro?.roleCor} />
                      </button>
                    )}
                    <div className={`max-w-[72%] space-y-1 ${isMe ? 'items-end' : 'items-start'}`}>
                      {!isMe && (
                        <button
                          type="button"
                          className="text-[10px] mb-0.5 ml-1 hover:underline cursor-pointer"
                          style={{ color: muted, background: 'transparent', border: 'none', padding: 0 }}
                          onClick={() => abrirPerfilMembro(g.senderId)}
                        >
                          {nome}
                        </button>
                      )}
                      {g.items.map((m, idx) => (
                        <div key={m.id}>
                          <div
                            className="px-3 py-2 rounded-2xl text-sm leading-relaxed"
                            style={{
                              background: isMe
                                ? 'linear-gradient(135deg, rgba(212,175,55,0.25), rgba(212,175,55,0.1))'
                                : isLight
                                  ? '#FFFFFF'
                                  : 'rgba(255,255,255,0.05)',
                              border: isMe
                                ? '1px solid rgba(212,175,55,0.3)'
                                : `1px solid ${isLight ? '#EDEDED' : 'rgba(255,255,255,0.07)'}`,
                              color: isLight ? '#1E1E1E' : '#ddd',
                              borderBottomRightRadius: isMe ? 4 : undefined,
                              borderBottomLeftRadius: !isMe ? 4 : undefined,
                            }}
                          >
                            {m.content}
                          </div>
                          {idx === g.items.length - 1 && (
                            <div
                              className={`text-[9px] mt-0.5 ${isMe ? 'text-right mr-1' : 'ml-1'}`}
                              style={{ color: muted }}
                            >
                              {formatarHora(m.created_at)}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="p-3 flex-shrink-0" style={{ borderTop: `1px solid ${border}` }}>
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
            <form onSubmit={enviar} className="flex items-center gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={active ? 'Escreva uma mensagem...' : 'Selecione uma conversa'}
                disabled={!active || enviando}
                className="input-glass flex-1 px-4 text-sm"
                style={{ height: 44 }}
                spellCheck
              />
              <button
                type="submit"
                disabled={!input.trim() || enviando || !active}
                aria-label="Enviar"
                className="btn-gold w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 disabled:opacity-50"
              >
                {enviando ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              </button>
            </form>
          </div>
        </GlassCard>
      </div>

      {/* DIREITA — participantes */}
      {rightOpen && (
        <div className="hidden lg:flex w-[260px] xl:w-[280px] flex-shrink-0 min-h-0 flex-col">
          <GlassCard
            intensity={0.25}
            style={{ padding: 0, height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
            contentClassName="flex flex-1 flex-col min-h-0 p-3"
          >
            <div
              className="text-[10px] font-bold tracking-widest mb-2 flex items-center gap-2 flex-shrink-0"
              style={{ color: muted }}
            >
              <Users size={12} /> PARTICIPANTES (
              {active?.members.length || team.length})
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-1">
              {(active?.members.length
                ? active.members
                : team.map((t) => ({
                    user_id: t.id,
                    name: t.name,
                    cargo: t.roleNome || t.cargo,
                    logo_url: t.logo_url,
                  }))
              ).map((m) => {
                const t = team.find((x) => x.id === m.user_id)
                const nome = t?.name || m.name || 'Membro'
                return (
                  <button
                    key={m.user_id}
                    type="button"
                    onClick={() => {
                      if (m.user_id === meId) {
                        abrirPerfilMembro(m.user_id)
                        return
                      }
                      // Clique: perfil; também permite abrir privada via botão implícito no painel
                      abrirPerfilMembro(m.user_id)
                    }}
                    onDoubleClick={() => {
                      if (meId && officeId && m.user_id !== meId) {
                        void abrirOuCriarPrivada(m.user_id, meId, officeId, team)
                      }
                    }}
                    className="w-full flex items-center gap-2 p-2 rounded-lg text-left transition-colors"
                    style={{
                      background: m.user_id === meId ? 'rgba(212,175,55,0.1)' : 'transparent',
                    }}
                  >
                    <Avatar nome={nome} logo={t?.logo_url || m.logo_url} size={32} cor={t?.roleCor} />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate" style={{ color: text }}>
                        {nome}
                        {m.user_id === meId ? ' (você)' : ''}
                      </div>
                      {(t?.roleNome || m.cargo) && (
                        <div className="text-[10px] truncate" style={{ color: '#D4AF37' }}>
                          {t?.roleNome || rotuloCargoChat(m.cargo) || m.cargo}
                        </div>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
            <p className="text-[10px] mt-2 flex-shrink-0" style={{ color: muted }}>
              Clique para ver o perfil · duplo clique abre conversa privada
            </p>
          </GlassCard>
        </div>
      )}

    </PageContainer>
  )
}
