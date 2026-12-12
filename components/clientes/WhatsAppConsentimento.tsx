'use client'

import { useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { MessageCircle, Ban, Check } from 'lucide-react'
import type { Database } from '@/lib/supabase/database.types'

type Props = {
  clientId: string
  optInEm?: string | null
  optOutEm?: string | null
  isLight?: boolean
  onChange?: () => void
}

function podeEnviar(optInEm?: string | null, optOutEm?: string | null): boolean {
  if (!optInEm) return false
  if (!optOutEm) return true
  return new Date(optInEm).getTime() > new Date(optOutEm).getTime()
}

/**
 * Opt-in / opt-out WhatsApp na ficha do cliente (LGPD).
 */
export default function WhatsAppConsentimento({
  clientId,
  optInEm,
  optOutEm,
  isLight = false,
  onChange,
}: Props) {
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [localIn, setLocalIn] = useState(optInEm)
  const [localOut, setLocalOut] = useState(optOutEm)

  const ativo = podeEnviar(localIn, localOut)
  const texto = isLight ? '#1E1E1E' : '#fff'
  const muted = '#888'

  async function authHeaders(): Promise<HeadersInit> {
    const supabase = createBrowserClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    )
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    return token
      ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
      : { 'Content-Type': 'application/json' }
  }

  async function registrar(optIn: boolean) {
    setBusy(true)
    setErro(null)
    try {
      const headers = await authHeaders()
      const res = await fetch(optIn ? '/api/whatsapp/opt-in' : '/api/whatsapp/opt-out', {
        method: 'POST',
        headers,
        body: JSON.stringify({ client_id: clientId, origem: 'ficha' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErro(
          typeof data.message === 'string'
            ? data.message
            : typeof data.error === 'string'
              ? data.error
              : 'Não foi possível atualizar o consentimento.',
        )
        return
      }
      const agora = new Date().toISOString()
      if (optIn) {
        setLocalIn(agora)
        setLocalOut(null)
      } else {
        setLocalOut(agora)
      }
      onChange?.()
    } catch {
      setErro('Falha de rede.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="rounded-2xl p-5 mb-6"
      style={{
        background: isLight ? '#fff' : 'rgba(255,255,255,0.02)',
        border: '1px solid rgba(37,211,102,0.25)',
      }}
    >
      <h3 className="font-bold text-sm flex items-center gap-2 mb-2" style={{ color: texto }}>
        <MessageCircle size={16} color="#25D366" />
        WhatsApp (Cloud API)
      </h3>
      <p className="text-xs leading-relaxed mb-3" style={{ color: muted }}>
        Só enviamos mensagens oficiais (templates Meta) com opt-in registrado (data). O cliente
        pode pedir para parar a qualquer momento.
      </p>

      {ativo ? (
        <p className="text-xs mb-3" style={{ color: '#22C55E' }}>
          <Check size={12} className="inline mr-1" />
          Opt-in ativo
          {localIn
            ? ` desde ${new Date(localIn).toLocaleString('pt-BR')}`
            : ''}
        </p>
      ) : (
        <p className="text-xs mb-3" style={{ color: '#F59E0B' }}>
          Sem opt-in ativo
          {localOut
            ? ` (opt-out em ${new Date(localOut).toLocaleString('pt-BR')})`
            : ''}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {!ativo && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void registrar(true)}
            className="text-xs px-3 py-1.5 rounded-lg font-medium disabled:opacity-50"
            style={{ background: 'rgba(37,211,102,0.15)', color: '#25D366', border: '1px solid rgba(37,211,102,0.35)' }}
          >
            Registrar opt-in
          </button>
        )}
        {ativo && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void registrar(false)}
            className="text-xs px-3 py-1.5 rounded-lg font-medium disabled:opacity-50 flex items-center gap-1"
            style={{ border: '1px solid rgba(239,68,68,0.35)', color: '#FCA5A5' }}
          >
            <Ban size={12} /> Parar de receber
          </button>
        )}
      </div>
      {erro && (
        <p className="text-xs mt-2" style={{ color: '#F87171' }}>
          {erro}
        </p>
      )}
    </div>
  )
}
