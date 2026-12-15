'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClientComponentClient } from '@/lib/supabase/client'
import { useNotificationsChannel } from '@/lib/realtime/useChannel'
import { useAuth } from '@/components/auth/AuthProvider'
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js'
import { motion } from 'framer-motion'
import Link from 'next/link'
import toast, { Toaster } from 'react-hot-toast'
import {
  Bell,
  CheckCheck,
  CheckSquare,
  FileText,
  Loader2,
  MessageSquare,
  Settings,
  Trash2,
  Users,
} from 'lucide-react'
import { PersonAvatar } from '@/components/avatar/PersonAvatar'
import { urlFotoPerfil } from '@/lib/selfie/upload'
import {
  NOTIF_PAGE_SIZE,
  categoriaDeTipo,
  estaEmAndamento,
  estaNaoLida,
  tempoRelativo,
  type NotifAba,
  type NotificationRow,
} from '@/lib/notifications'
import { CHAT_ACTIVE_EVENT, obterConversaAtivaAtual } from '@/lib/chat-presence'
import { CHAT_UNREAD_REFRESH_EVENT } from '@/lib/chat-unread-events'
import {
  adjustNotificationsUnreadCount,
  setNotificationsUnreadCount,
  subscribeNotificationsUnread,
  syncNotificationsUnread,
} from '@/lib/notifications-unread-counter'
import { DownloadButtons } from '@/components/DownloadButtons'
import { useEscapeKey } from '@/lib/use-escape-key'
import { iniciaisNome } from '@/lib/nome-exibicao'
import type { SystemNotice } from '@/lib/system-notices'

interface NotifDoc {
  id: string
  title?: string | null
  agent_type?: string | null
  type?: string | null
  client_name?: string | null
  content?: string | null
  created_at: string
}

type Props = {
  isLight: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseOthers?: () => void
  systemNotices?: SystemNotice[]
  onDismissSystemNotice?: (id: string) => void
  /** Classes extras no botão do sino (ex.: tamanho na top bar). */
  buttonClassName?: string
}

const ABAS: { id: NotifAba; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'mensagens', label: 'Mensagens' },
  { id: 'tarefas', label: 'Tarefas' },
  { id: 'sistema', label: 'Sistema' },
]

function tituloDocumento(d: NotifDoc) {
  return d.title || d.agent_type || d.type || 'Documento'
}

function iconeTipo(n: NotificationRow) {
  const cat = (n.categoria as string) || categoriaDeTipo(n.type)
  if (cat === 'mensagens') return MessageSquare
  if (cat === 'tarefas') return CheckSquare
  if (
    n.type === 'invite_accepted' ||
    n.type === 'office_joined' ||
    n.type === 'office_invite' ||
    n.type === 'role_changed'
  ) {
    return Users
  }
  if (n.document_id || n.type === 'petition_generated' || n.type === 'success') return FileText
  return Bell
}

function avatarIniciais(n: NotificationRow) {
  const nome =
    n.ator?.name ||
    n.ator?.display_name ||
    (typeof n.meta?.sender_name === 'string' ? n.meta.sender_name : null) ||
    n.title?.split(':')[0] ||
    '?'
  return iniciaisNome(String(nome))
}

export function NotificationBell({
  isLight,
  open,
  onOpenChange,
  onCloseOthers,
  systemNotices = [],
  onDismissSystemNotice,
  buttonClassName = '',
}: Props) {
  const router = useRouter()
  const supabase = createClientComponentClient()
  const { user, ready: authReady } = useAuth()
  const userId = authReady ? user?.id ?? null : null
  const [items, setItems] = useState<NotificationRow[]>([])
  const [unread, setUnread] = useState(0)
  const [aba, setAba] = useState<NotifAba>('todas')
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [atores, setAtores] = useState<Record<string, { name?: string | null; logo_url?: string | null; selfie_url?: string | null }>>(
    {}
  )
  const [docModalOpen, setDocModalOpen] = useState(false)
  const [notifDoc, setNotifDoc] = useState<NotifDoc | null>(null)
  const [notifDocLoading, setNotifDocLoading] = useState(false)
  const [notifDocError, setNotifDocError] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const seenToastIds = useRef<Set<string>>(new Set())
  const chatActiveRef = useRef<string | null>(null)

  const panelBg = isLight ? '#FFFFFF' : '#141410'
  const panelBorder = isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.2)'
  const panelShadow = isLight ? '0 10px 30px rgba(0,0,0,0.10)' : '0 12px 40px rgba(0,0,0,0.6)'
  const textMain = isLight ? '#1E1E1E' : '#fff'
  const textMuted = isLight ? '#6B7280' : '#888'
  const textBody = isLight ? '#374151' : '#bbb'

  const atoresRef = useRef(atores)
  atoresRef.current = atores

  const enrichAtores = useCallback(
    async (rows: NotificationRow[]) => {
      const known = atoresRef.current
      const ids = [
        ...new Set(
          rows
            .map((r) => r.ator_id)
            .filter((id): id is string => typeof id === 'string' && id.length > 0 && !known[id])
        ),
      ]
      if (!ids.length) return
      const { data } = await supabase
        .from('lawyers')
        .select('id, name, logo_url, selfie_url')
        .in('id', ids)
      if (!data?.length) return
      setAtores((prev) => {
        const next = { ...prev }
        for (const a of data) {
          next[a.id] = {
            name: a.name,
            logo_url: a.logo_url,
            selfie_url: a.selfie_url,
          }
        }
        return next
      })
    },
    [supabase]
  )

  const loadList = useCallback(
    async (opts?: { reset?: boolean; cursor?: string | null; abaOverride?: NotifAba }) => {
      const reset = opts?.reset !== false && !opts?.cursor
      const tab = opts?.abaOverride || aba
      if (reset) setLoading(true)
      else setLoadingMore(true)
      try {
        const qs = new URLSearchParams({ aba: tab, limit: String(NOTIF_PAGE_SIZE) })
        if (opts?.cursor) qs.set('cursor', opts.cursor)
        const res = await fetch(`/api/notifications?${qs}`)
        if (!res.ok) return
        const json = await res.json()
        const rows = (json.items || []) as NotificationRow[]
        setNextCursor(json.nextCursor || null)
        setItems((prev) => (opts?.cursor ? [...prev, ...rows] : rows))
        void enrichAtores(rows)
      } finally {
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [aba, enrichAtores]
  )

  useEffect(() => {
    return subscribeNotificationsUnread(setUnread)
  }, [])

  useEffect(() => {
    // Contagem: lib/notifications-unread-counter já escuta CHAT_UNREAD_REFRESH_EVENT.
    // Aqui só refresca a lista se o painel estiver aberto.
    function onChatRead() {
      if (open) void loadList({ reset: true })
    }
    window.addEventListener(CHAT_UNREAD_REFRESH_EVENT, onChatRead)
    return () => window.removeEventListener(CHAT_UNREAD_REFRESH_EVENT, onChatRead)
  }, [open, loadList])

  useEffect(() => {
    if (open) void loadList({ reset: true })
  }, [open, aba]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onChat = (e: Event) => {
      const detail = (e as CustomEvent).detail as { conversationId?: string | null }
      chatActiveRef.current = detail?.conversationId ?? obterConversaAtivaAtual()
    }
    chatActiveRef.current = obterConversaAtivaAtual()
    window.addEventListener(CHAT_ACTIVE_EVENT, onChat)
    return () => window.removeEventListener(CHAT_ACTIVE_EVENT, onChat)
  }, [])

  const onNotifRealtimeRef =
    useRef<(payload: RealtimePostgresChangesPayload<NotificationRow>) => void>(() => {})

  useEffect(() => {
    onNotifRealtimeRef.current = (payload) => {
            const event = payload.eventType
            const row = (payload.new || payload.old) as NotificationRow
            if (!row?.id) {
              void syncNotificationsUnread(true)
              return
            }

            if (event === 'INSERT') {
              const conversaAberta =
                row.type === 'chat_message' &&
                row.ref_id &&
                (chatActiveRef.current === row.ref_id ||
                  obterConversaAtivaAtual() === row.ref_id)

              if (!conversaAberta && row.read !== true) {
                adjustNotificationsUnreadCount(1)
                if (open) {
                  setItems((prev) => {
                    const without = prev.filter(
                      (p) =>
                        !(
                          p.type === 'chat_message' &&
                          row.type === 'chat_message' &&
                          p.ref_id &&
                          p.ref_id === row.ref_id
                        )
                    )
                    return [row, ...without]
                  })
                  void enrichAtores([row])
                }
                if (!seenToastIds.current.has(row.id)) {
                  seenToastIds.current.add(row.id)
                  mostrarToast(row)
                }
              } else if (open) {
                void loadList({ reset: true })
              }
              // Coalesce: evita N GETs em rajada de inserts
              void syncNotificationsUnread(true)
              return
            }

            if (event === 'UPDATE') {
              const updated = payload.new as NotificationRow
              const old = payload.old as NotificationRow | undefined
              setItems((prev) => {
                const exists = prev.some((p) => p.id === updated.id)
                if (!exists && updated.ocultada_em == null) {
                  return [updated, ...prev]
                }
                return prev
                  .map((p) => (p.id === updated.id ? { ...p, ...updated } : p))
                  .filter((p) => !p.ocultada_em)
                  .sort((a, b) => b.created_at.localeCompare(a.created_at))
              })

              const conversaAberta =
                updated.type === 'chat_message' &&
                updated.ref_id &&
                (chatActiveRef.current === updated.ref_id ||
                  obterConversaAtivaAtual() === updated.ref_id)
              const novaMsgChat =
                updated.type === 'chat_message' &&
                updated.read !== true &&
                old?.created_at !== updated.created_at &&
                !conversaAberta
              if (novaMsgChat) {
                const toastKey = `${updated.id}:${updated.created_at}`
                if (!seenToastIds.current.has(toastKey)) {
                  seenToastIds.current.add(toastKey)
                  mostrarToast(updated)
                }
              }
              // UPDATE em massa (ex.: marcar chat lido) → 1 GET coalescido
              void syncNotificationsUnread(true)
              return
            }

            if (event === 'DELETE') {
              const old = payload.old as NotificationRow
              setItems((prev) => prev.filter((p) => p.id !== old.id))
              void syncNotificationsUnread(true)
            }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, open])

  useNotificationsChannel(
    userId,
    (channel) =>
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `lawyer_id=eq.${userId}`,
        },
        (payload) =>
          onNotifRealtimeRef.current(
            payload as RealtimePostgresChangesPayload<NotificationRow>,
          ),
      ),
    Boolean(userId),
  )

  function mostrarToast(n: NotificationRow) {
    toast.custom(
      (t) => (
        <div
          className="flex items-start gap-3 max-w-sm rounded-xl px-3.5 py-3 shadow-lg"
          style={{
            background: isLight ? '#FFFFFF' : '#1A1A14',
            border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.25)',
            color: textMain,
          }}
        >
          <Bell size={16} style={{ color: '#D4AF37', marginTop: 2, flexShrink: 0 }} />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold truncate">{n.title}</div>
            {n.corpo && (
              <div className="text-[11px] mt-0.5 truncate" style={{ color: textMuted }}>
                {n.corpo}
              </div>
            )}
          </div>
          <button
            type="button"
            className="text-[11px] font-semibold px-2 py-1 rounded-md flex-shrink-0"
            style={{ background: 'rgba(212,175,55,0.15)', color: '#D4AF37' }}
            onClick={() => {
              toast.dismiss(t.id)
              void abrirNotificacao(n)
            }}
          >
            Ver
          </button>
        </div>
      ),
      { duration: 4500, position: 'bottom-right' }
    )
  }

  async function marcarLida(id: string) {
    setItems((prev) =>
      prev.map((x) =>
        x.id === id ? { ...x, read: true, lida_em: new Date().toISOString(), unread_count: 0 } : x
      )
    )
    adjustNotificationsUnreadCount(-1)
    await fetch(`/api/notifications/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ read: true }),
    })
  }

  async function apagar(id: string) {
    setItems((prev) => prev.filter((x) => x.id !== id))
    await fetch(`/api/notifications/${id}`, { method: 'DELETE' })
    void syncNotificationsUnread(true)
  }

  async function marcarTodasLidas() {
    setItems((prev) =>
      prev.map((x) => ({ ...x, read: true, lida_em: new Date().toISOString(), unread_count: 0 }))
    )
    setNotificationsUnreadCount(0)
    // Inclui avisos de sistema (ex.: Termos e Privacidade).
    for (const sn of systemNotices) {
      onDismissSystemNotice?.(sn.id)
    }
    await fetch('/api/notifications/mark-all-read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ categoria: aba === 'todas' ? null : aba }),
    })
  }

  async function limparTodas() {
    if (!confirm('Remover todas as notificações da lista?')) return
    setItems([])
    setNotificationsUnreadCount(0)
    await fetch('/api/notifications', { method: 'DELETE' })
  }

  async function abrirNotificacao(n: NotificationRow) {
    if (estaEmAndamento(n)) return
    onOpenChange(false)

    if (estaNaoLida(n)) {
      void marcarLida(n.id)
    }

    if (n.document_id) {
      setNotifDoc(null)
      setNotifDocError('')
      setNotifDocLoading(true)
      setDocModalOpen(true)
      const { data, error } = await supabase
        .from('documents')
        .select('id, title, agent_type, client_name, content, created_at')
        .eq('id', n.document_id)
        .maybeSingle()
      setNotifDocLoading(false)
      if (error || !data) {
        setNotifDocError('Documento não encontrado. Ele pode ter sido excluído.')
        return
      }
      setNotifDoc(data as NotifDoc)
      return
    }

    if (n.link) {
      router.push(n.link)
    }
  }

  function fecharDocumento() {
    setDocModalOpen(false)
    setNotifDoc(null)
    setNotifDocError('')
    setNotifDocLoading(false)
  }

  useEscapeKey(docModalOpen, fecharDocumento)
  useEscapeKey(open && !docModalOpen, () => onOpenChange(false))

  const rootRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) onOpenChange(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open, onOpenChange])

  function onScrollList() {
    const el = listRef.current
    if (!el || !nextCursor || loadingMore) return
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 48) {
      void loadList({ cursor: nextCursor, reset: false })
    }
  }

  const systemVisible =
    aba === 'todas' || aba === 'sistema' ? systemNotices : []
  const unreadTotal = unread + systemNotices.length
  const badge = unreadTotal > 99 ? '99+' : String(unreadTotal)

  return (
    <>
      <Toaster
        position="bottom-right"
        containerClassName="marple-notif-toaster"
        containerStyle={{ bottom: 88, right: 20 }}
        toastOptions={{
          className: 'marple-notif-toast',
          style: { background: 'transparent', boxShadow: 'none', padding: 0 },
        }}
      />
      <div className="relative" ref={rootRef}>
        <button
          aria-label="Notificações"
          onClick={() => {
            onCloseOthers?.()
            onOpenChange(!open)
          }}
          className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-all hover:bg-white/5 ${buttonClassName}`}
          style={{ color: isLight ? '#2C2C2C' : '#999' }}
        >
          <Bell size={17} />
          {unreadTotal > 0 && (
            <span
              key={badge}
              className="marple-notif-badge-pulse absolute -top-0.5 -right-0.5 min-w-4 h-4 px-0.5 rounded-full text-[8px] flex items-center justify-center font-bold"
              style={{ background: '#3B82F6', color: '#fff' }}
            >
              {badge}
            </span>
          )}
        </button>

        {open && (
          <div
            className="absolute right-0 top-12 w-[22rem] rounded-2xl z-40 overflow-hidden flex flex-col"
            style={{
              background: panelBg,
              border: panelBorder,
              boxShadow: panelShadow,
              maxHeight: 'min(32rem, calc(100vh - 5rem))',
            }}
          >
            <div className="px-4 pt-3 pb-2 flex-shrink-0">
              <div className="flex items-center justify-between mb-2">
                <div className="text-sm font-bold" style={{ color: textMain }}>
                  Notificações
                </div>
                <div className="flex items-center gap-2">
                  {items.some(estaNaoLida) && (
                    <button
                      type="button"
                      onClick={() => void marcarTodasLidas()}
                      className="text-[10px] transition-opacity hover:opacity-80 inline-flex items-center gap-1"
                      style={{ color: '#D4AF37' }}
                      title="Marcar todas como lidas"
                    >
                      <CheckCheck size={12} /> Marcar todas como lidas
                    </button>
                  )}
                  {items.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void limparTodas()}
                      className="text-[10px] transition-opacity hover:opacity-80"
                      style={{ color: '#EF4444' }}
                    >
                      Limpar
                    </button>
                  )}
                </div>
              </div>

              <div className="flex gap-1 overflow-x-auto pb-1">
                {ABAS.map((a) => {
                  const active = aba === a.id
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setAba(a.id)}
                      className="text-[11px] px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition-colors"
                      style={{
                        background: active ? 'rgba(212,175,55,0.18)' : 'transparent',
                        color: active ? '#D4AF37' : textMuted,
                      }}
                    >
                      {a.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div
              ref={listRef}
              onScroll={onScrollList}
              className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5"
              style={{ minHeight: 120 }}
            >
              {loading ? (
                <div className="flex justify-center py-8">
                  <Loader2 size={18} className="animate-spin" style={{ color: '#D4AF37' }} />
                </div>
              ) : items.length === 0 && systemVisible.length === 0 ? (
                <div className="text-center py-8 text-xs" style={{ color: textMuted }}>
                  Nenhuma notificação
                </div>
              ) : (
                <>
                {systemVisible.map((sn) => (
                  <div
                    key={sn.id}
                    className="flex items-start gap-2.5 p-2.5 rounded-xl"
                    style={{ background: isLight ? 'rgba(217,162,27,0.08)' : 'rgba(217,162,27,0.1)' }}
                  >
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                      style={{
                        background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
                        color: '#D4AF37',
                      }}
                    >
                      <FileText size={14} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold" style={{ color: textMain }}>
                        {sn.title}
                      </div>
                      <p className="text-[11px] mt-0.5 leading-snug" style={{ color: textBody }}>
                        {sn.body}
                      </p>
                      <div className="flex flex-wrap gap-x-2 gap-y-1 mt-1.5">
                        {sn.links?.map((l) => (
                          <Link
                            key={l.href}
                            href={l.href}
                            className="text-[11px] font-semibold underline underline-offset-2"
                            style={{ color: '#D4AF37' }}
                            onClick={() => {
                              onDismissSystemNotice?.(sn.id)
                              onOpenChange(false)
                            }}
                          >
                            {l.label}
                          </Link>
                        ))}
                        {sn.link && (
                          <Link
                            href={sn.link}
                            className="text-[11px] font-semibold underline underline-offset-2"
                            style={{ color: '#D4AF37' }}
                            onClick={() => {
                              onDismissSystemNotice?.(sn.id)
                              onOpenChange(false)
                            }}
                          >
                            Completar
                          </Link>
                        )}
                        <button
                          type="button"
                          className="text-[11px] font-medium"
                          style={{ color: textMuted }}
                          onClick={() => onDismissSystemNotice?.(sn.id)}
                        >
                          Ok, entendi
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
                {items.map((n) => {
                  const emAndamento = estaEmAndamento(n)
                  const clicavel = !emAndamento && Boolean(n.document_id || n.link)
                  const naoLida = estaNaoLida(n)
                  const ator = n.ator_id ? atores[n.ator_id] : null
                  const Icon = iconeTipo(n)
                  const pct =
                    typeof n.progress === 'number'
                      ? Math.max(0, Math.min(100, n.progress))
                      : null
                  const preview =
                    n.corpo ||
                    (n.unread_count && n.unread_count > 1
                      ? `${n.unread_count} novas mensagens`
                      : null)

                  return (
                    <div
                      key={n.id}
                      role={clicavel ? 'button' : undefined}
                      tabIndex={clicavel ? 0 : undefined}
                      onClick={clicavel ? () => void abrirNotificacao(n) : undefined}
                      onKeyDown={
                        clicavel
                          ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                void abrirNotificacao(n)
                              }
                            }
                          : undefined
                      }
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl transition-colors group ${
                        clicavel
                          ? 'cursor-pointer hover:bg-[rgba(212,175,55,0.10)]'
                          : 'hover:bg-[rgba(212,175,55,0.05)]'
                      }`}
                    >
                      <div className="relative flex-shrink-0 mt-0.5">
                        {n.ator_id || n.type === 'chat_message' || ator?.logo_url || ator?.selfie_url ? (
                          <PersonAvatar
                            name={
                              ator?.name ||
                              n.ator?.name ||
                              (typeof n.meta?.sender_name === 'string' ? n.meta.sender_name : null) ||
                              n.title?.split(':')[0] ||
                              '?'
                            }
                            src={urlFotoPerfil(ator?.selfie_url, ator?.logo_url)}
                            size={32}
                            showRoleDot={false}
                            surfaceColor={isLight ? '#FFFFFF' : '#14120C'}
                            initialsFallback={avatarIniciais({ ...n, ator: ator || n.ator })}
                          />
                        ) : (
                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center"
                            style={{
                              background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
                              color: '#D4AF37',
                            }}
                          >
                            <Icon size={14} />
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start gap-2">
                          <span
                            className={`text-xs flex-1 leading-snug ${naoLida ? 'font-bold' : 'font-medium'}`}
                            style={{ color: textMain }}
                          >
                            {n.title}
                          </span>
                          <span className="text-[9px] flex-shrink-0 mt-0.5" style={{ color: textMuted }}>
                            {tempoRelativo(n.created_at)}
                          </span>
                          {naoLida && (
                            <span
                              className="w-2 h-2 rounded-full flex-shrink-0 mt-1"
                              style={{ background: '#3B82F6' }}
                              aria-label="Não lida"
                            />
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              void apagar(n.id)
                            }}
                            className="opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 p-0.5 rounded"
                            style={{ color: '#EF4444' }}
                            aria-label="Excluir notificação"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                        {preview && (
                          <div className="text-[11px] mt-0.5 truncate" style={{ color: textBody }}>
                            {preview}
                          </div>
                        )}
                        {emAndamento && (
                          <div className="mt-1.5">
                            <div
                              className="w-full h-1 rounded-full overflow-hidden"
                              style={{
                                background: isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)',
                              }}
                            >
                              {pct === null ? (
                                <motion.div
                                  className="h-full rounded-full"
                                  style={{
                                    width: '40%',
                                    background: 'linear-gradient(90deg, #D4AF37, #F0D060)',
                                  }}
                                  animate={{ x: ['-100%', '250%'] }}
                                  transition={{ duration: 1.4, repeat: Infinity, ease: 'linear' }}
                                />
                              ) : (
                                <div
                                  className="h-full rounded-full transition-all duration-500"
                                  style={{
                                    width: `${pct}%`,
                                    background: 'linear-gradient(90deg, #D4AF37, #F0D060)',
                                  }}
                                />
                              )}
                            </div>
                            <div className="text-[9px] mt-1" style={{ color: '#D4AF37' }}>
                              {pct === null ? 'Em andamento...' : `Em andamento · ${pct}%`}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
                </>
              )}
              {loadingMore && (
                <div className="flex justify-center py-3">
                  <Loader2 size={14} className="animate-spin" style={{ color: '#D4AF37' }} />
                </div>
              )}
            </div>

            <div
              className="px-3 py-2 flex-shrink-0"
              style={{ borderTop: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)' }}
            >
              <Link
                href="/configuracoes?tab=notificacoes"
                onClick={() => onOpenChange(false)}
                className="flex items-center gap-1.5 text-[11px] transition-opacity hover:opacity-80"
                style={{ color: textMuted }}
              >
                <Settings size={12} /> Preferências de notificação
              </Link>
            </div>
          </div>
        )}
      </div>

      {docModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)' }}
          onClick={fecharDocumento}
        >
          <div
            className="w-full max-w-3xl max-h-[85vh] overflow-auto rounded-2xl p-8"
            style={{
              background: isLight ? '#FFFFFF' : '#0A0A0A',
              border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.2)',
              boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {notifDocLoading ? (
              <div className="flex flex-col items-center justify-center gap-3 py-16">
                <Loader2 size={24} className="animate-spin" style={{ color: '#D4AF37' }} />
                <p className="text-xs" style={{ color: '#888' }}>
                  Carregando documento...
                </p>
              </div>
            ) : notifDocError ? (
              <div className="text-center py-12">
                <FileText size={36} className="mx-auto mb-3" style={{ color: '#444' }} />
                <p className="text-sm mb-4" style={{ color: textBody }}>
                  {notifDocError}
                </p>
                <button
                  onClick={fecharDocumento}
                  className="text-xs px-4 py-2 rounded-lg"
                  style={{ border: '1px solid rgba(212,175,55,0.3)', color: '#D4AF37' }}
                >
                  Fechar
                </button>
              </div>
            ) : notifDoc ? (
              <>
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold truncate" style={{ color: textMain }}>
                      {tituloDocumento(notifDoc)}
                    </h2>
                    <p className="text-xs mt-1" style={{ color: '#888' }}>
                      {notifDoc.client_name
                        ? `Cliente: ${notifDoc.client_name}`
                        : 'Sem cliente vinculado'}
                      {' · '}
                      {new Date(notifDoc.created_at).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <DownloadButtons
                      text={notifDoc.content || ''}
                      fileName={(notifDoc.title || 'peticao').replace(/\s+/g, '-').toLowerCase()}
                    />
                    <button
                      onClick={fecharDocumento}
                      className="text-lg ml-1 transition-colors hover:text-white"
                      style={{ color: isLight ? '#5E5E5E' : '#888' }}
                      aria-label="Fechar"
                    >
                      ×
                    </button>
                  </div>
                </div>
                <div
                  className="font-mono text-xs leading-relaxed whitespace-pre-wrap"
                  style={{ color: textBody }}
                >
                  {notifDoc.content || 'Conteúdo não disponível.'}
                </div>
                <div
                  className="mt-6 pt-4"
                  style={{
                    borderTop: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)',
                  }}
                >
                  <Link
                    href="/documentos"
                    onClick={fecharDocumento}
                    className="text-xs"
                    style={{ color: '#D4AF37' }}
                  >
                    Abrir em Meus Documentos →
                  </Link>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </>
  )
}
