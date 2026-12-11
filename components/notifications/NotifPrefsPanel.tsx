'use client'

import { useEffect, useState } from 'react'
import { Check, Loader2, MessageSquare, CheckSquare, Settings } from 'lucide-react'
import {
  DEFAULT_NOTIF_PREFS,
  type NotificationPreferences,
} from '@/lib/notifications'

type Props = { isLight: boolean }

const ITENS: {
  key: keyof NotificationPreferences
  label: string
  desc: string
  icon: typeof MessageSquare
}[] = [
  {
    key: 'mensagens',
    label: 'Mensagens',
    desc: 'Novas mensagens no Chat Interno (privadas, grupos e geral).',
    icon: MessageSquare,
  },
  {
    key: 'tarefas',
    label: 'Tarefas',
    desc: 'Atribuições, conclusões, prazos e petições ligadas a tarefas.',
    icon: CheckSquare,
  },
  {
    key: 'sistema',
    label: 'Sistema',
    desc: 'Convites, cargos, clientes e avisos gerais do escritório.',
    icon: Settings,
  },
]

export function NotifPrefsPanel({ isLight }: Props) {
  const [prefs, setPrefs] = useState<NotificationPreferences>({ ...DEFAULT_NOTIF_PREFS })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [warning, setWarning] = useState('')

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/notifications/preferences')
        if (res.ok) {
          const json = await res.json()
          if (json.preferences) setPrefs(json.preferences)
        }
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  async function salvar() {
    setSaving(true)
    setWarning('')
    try {
      const res = await fetch('/api/notifications/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prefs),
      })
      const json = await res.json().catch(() => ({}))
      if (json.preferences) setPrefs(json.preferences)
      if (json.warning) {
        setWarning(
          'Preferências salvas localmente na sessão; aplique a migration no Supabase para persistir.'
        )
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } finally {
      setSaving(false)
    }
  }

  const cardBg = isLight ? '#fff' : 'rgba(255,255,255,0.03)'
  const border = '1px solid rgba(212,175,55,0.25)'
  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#888'

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs py-4" style={{ color: muted }}>
        <Loader2 size={14} className="animate-spin" /> Carregando preferências…
      </div>
    )
  }

  return (
    <div>
      <h3 className="font-bold text-sm mb-1" style={{ color: title }}>
        Notificações no app
      </h3>
      <p className="text-xs mb-4" style={{ color: muted }}>
        Controle o que aparece no sininho e nos toasts. E-mails de conta e segurança não são
        afetados.
      </p>
      <div className="space-y-2 mb-4">
        {ITENS.map(({ key, label, desc, icon: Icon }) => (
          <label
            key={key}
            className="flex items-start gap-3 p-4 rounded-xl cursor-pointer"
            style={{ background: cardBg, border }}
          >
            <input
              type="checkbox"
              checked={prefs[key] !== false}
              onChange={(e) => setPrefs((p) => ({ ...p, [key]: e.target.checked }))}
              style={{ marginTop: 3, accentColor: '#D4AF37' }}
            />
            <span className="flex-1 min-w-0">
              <span className="flex items-center gap-1.5 text-sm font-medium" style={{ color: isLight ? '#1E1E1E' : '#eee' }}>
                <Icon size={14} style={{ color: '#D4AF37' }} /> {label}
              </span>
              <span className="block text-xs mt-1" style={{ color: muted }}>
                {desc}
              </span>
            </span>
          </label>
        ))}
      </div>
      {warning && (
        <p className="text-[11px] mb-2" style={{ color: '#D4AF37' }}>
          {warning}
        </p>
      )}
      <button
        type="button"
        onClick={() => void salvar()}
        disabled={saving}
        className="btn-gold flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm"
      >
        {saving ? (
          <>
            <Loader2 size={15} className="animate-spin" /> Salvando...
          </>
        ) : saved ? (
          <>
            <Check size={15} /> Salvo!
          </>
        ) : (
          'Salvar preferências'
        )}
      </button>
    </div>
  )
}
