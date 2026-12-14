'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Bell,
  CheckCheck,
  MessageSquare,
  CheckSquare,
  FileText,
  Users,
  ArrowRight,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import {
  categoriaDeTipo,
  estaNaoLida,
  tempoRelativo,
  type NotificationRow,
} from '@/lib/notifications'
import {
  adjustNotificationsUnreadCount,
  setNotificationsUnreadCount,
  subscribeNotificationsUnread,
} from '@/lib/notifications-unread-counter'
import { dispatchAbrirNotificacoes } from '@/lib/dashboard-keyboard'

interface Props {
  isLight: boolean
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
  if (n.document_id || n.type === 'petition_generated' || n.type === 'success') {
    return FileText
  }
  return Bell
}

/** Cor do ícone por tipo/categoria */
function corIcone(n: NotificationRow): string {
  const cat = (n.categoria as string) || categoriaDeTipo(n.type)
  if (cat === 'mensagens') return '#3B82F6'
  if (cat === 'tarefas') return '#A855F7'
  if (n.type === 'warning') return '#F59E0B'
  if (n.type === 'success') return '#22C55E'
  return '#D4AF37'
}

export function CardNotificacoes({ isLight }: Props) {
  const router = useRouter()
  const [items, setItems] = useState<NotificationRow[]>([])
  const [unread, setUnread] = useState(0)
  const [loading, setLoading] = useState(true)

  const textMain = isLight ? '#1E1E1E' : '#fff'
  const textMuted = isLight ? '#6B7280' : '#9ca3af'
  const textBody = isLight ? '#374151' : '#bbb'
  const iconBg = isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)'

  const fetchItems = useCallback(async () => {
    setLoading(true)
    try {
      const listRes = await fetch('/api/notifications?limit=6')
      if (listRes.ok) {
        const json = (await listRes.json()) as { items?: NotificationRow[] }
        setItems(json.items ?? [])
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    return subscribeNotificationsUnread(setUnread)
  }, [])

  useEffect(() => {
    void fetchItems()
  }, [fetchItems])

  async function marcarLida(id: string) {
    setItems((prev) =>
      prev.map((x) =>
        x.id === id
          ? { ...x, read: true, lida_em: new Date().toISOString(), unread_count: 0 }
          : x
      )
    )
    adjustNotificationsUnreadCount(-1)
    await fetch(`/api/notifications/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ read: true }),
    })
  }

  async function marcarTodasLidas() {
    setItems((prev) =>
      prev.map((x) => ({ ...x, read: true, lida_em: new Date().toISOString(), unread_count: 0 }))
    )
    setNotificationsUnreadCount(0)
    await fetch('/api/notifications/mark-all-read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ categoria: null }),
    })
  }

  async function abrirNotificacao(n: NotificationRow) {
    if (estaNaoLida(n)) void marcarLida(n.id)
    if (n.link) {
      router.push(n.link)
    }
  }

  const badge = unread > 99 ? '99+' : String(unread)

  return (
    <GlassCard
      intensity={0.4}
      style={{ padding: 20, height: '100%', display: 'flex', flexDirection: 'column' }}
    >
      {/* Cabeçalho */}
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-bold text-sm flex items-center gap-2" style={{ color: textMain }}>
          <Bell size={14} color="#D4AF37" />
          Notificações
          {unread > 0 && (
            <span
              className="min-w-4 h-4 px-1 rounded-full text-[8px] flex items-center justify-center font-bold"
              style={{ background: '#3B82F6', color: '#fff' }}
            >
              {badge}
            </span>
          )}
        </h3>
        <div className="flex items-center gap-2.5">
          {items.some(estaNaoLida) && (
            <button
              type="button"
              onClick={() => void marcarTodasLidas()}
              className="text-[10px] inline-flex items-center gap-1 transition-opacity hover:opacity-70"
              style={{ color: '#D4AF37' }}
              title="Marcar todas como lidas"
            >
              <CheckCheck size={11} />
              Marcar lidas
            </button>
          )}
          <button
            type="button"
            onClick={dispatchAbrirNotificacoes}
            className="text-[10px] inline-flex items-center gap-1 transition-opacity hover:opacity-70"
            style={{ color: textMuted }}
            title="Abrir central de notificações"
          >
            Ver todas <ArrowRight size={10} />
          </button>
        </div>
      </div>

      {/* Lista ou estados alternativos */}
      <div className="flex-1 min-h-0">
        {loading ? (
          <div className="flex justify-center py-10">
            <div
              className="w-5 h-5 rounded-full border-2 animate-spin"
              style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
            />
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 gap-3">
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(212,175,55,0.08)' }}
            >
              <Bell size={24} color="#D4AF37" strokeWidth={1.5} />
            </div>
            <p className="text-xs font-semibold" style={{ color: textMain }}>
              Tudo em dia por aqui
            </p>
            <p className="text-[10px]" style={{ color: textMuted }}>
              Nenhuma notificação nova
            </p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {items.map((n) => {
              const naoLida = estaNaoLida(n)
              const Icon = iconeTipo(n)
              const cor = corIcone(n)
              const clicavel = Boolean(n.link || n.document_id)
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
                  className={`flex items-start gap-2.5 p-2 rounded-xl transition-colors ${
                    clicavel
                      ? 'cursor-pointer hover:bg-[rgba(212,175,55,0.08)]'
                      : 'hover:bg-[rgba(255,255,255,0.03)]'
                  }`}
                >
                  {/* Avatar / ícone do tipo */}
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                    style={{ background: iconBg, color: cor }}
                  >
                    <Icon size={14} />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start gap-1.5">
                      <span
                        className={`text-xs leading-snug flex-1 ${naoLida ? 'font-bold' : 'font-medium'}`}
                        style={{ color: textMain }}
                      >
                        {n.title}
                      </span>
                      {/* Bolinha azul para não lidas */}
                      {naoLida && (
                        <span
                          className="w-2 h-2 rounded-full flex-shrink-0 mt-1"
                          style={{ background: '#3B82F6' }}
                          aria-label="Não lida"
                        />
                      )}
                    </div>
                    {preview && (
                      <div
                        className="text-[11px] truncate mt-0.5"
                        style={{ color: textBody }}
                      >
                        {preview}
                      </div>
                    )}
                    <div className="text-[9px] mt-0.5" style={{ color: textMuted }}>
                      {tempoRelativo(n.created_at)}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </GlassCard>
  )
}
