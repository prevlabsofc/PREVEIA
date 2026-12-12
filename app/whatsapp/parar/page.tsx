'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Ban, CheckCircle2 } from 'lucide-react'

function PararWhatsAppInner() {
  const params = useSearchParams()
  const token = params.get('t') || ''
  const [estado, setEstado] = useState<'idle' | 'enviando' | 'ok' | 'erro'>('idle')
  const [msg, setMsg] = useState<string | null>(null)

  async function confirmar() {
    if (!token || estado === 'enviando') return
    setEstado('enviando')
    setMsg(null)
    try {
      const res = await fetch('/api/whatsapp/opt-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setEstado('erro')
        setMsg(
          typeof data.error === 'string'
            ? data.error
            : 'Não foi possível processar o pedido.',
        )
        return
      }
      setEstado('ok')
    } catch {
      setEstado('erro')
      setMsg('Falha de rede. Tente de novo.')
    }
  }

  return (
    <div className="min-h-screen" style={{ background: '#050505' }}>
      <header
        className="border-b px-6 py-4"
        style={{ borderColor: 'rgba(255,255,255,0.06)' }}
      >
        <Link href="/" className="text-xl font-black tracking-tight">
          <span className="text-white">Mar</span>
          <span style={{ color: '#D4AF37' }}>ple</span>
        </Link>
      </header>

      <main className="max-w-md mx-auto px-5 py-16">
        <div
          className="rounded-3xl p-8 text-center space-y-4"
          style={{
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          {estado === 'ok' ? (
            <>
              <CheckCircle2 size={40} color="#22C55E" className="mx-auto" />
              <h1 className="text-xl font-bold text-white">Pronto</h1>
              <p className="text-sm text-gray-400 leading-relaxed">
                Você não receberá mais mensagens WhatsApp deste escritório via Marple.
                Se mudar de ideia, peça ao escritório para registrar um novo opt-in.
              </p>
            </>
          ) : (
            <>
              <Ban size={40} color="#F59E0B" className="mx-auto" />
              <h1 className="text-xl font-bold text-white">Parar WhatsApp</h1>
              <p className="text-sm text-gray-400 leading-relaxed">
                Confirme para deixar de receber mensagens WhatsApp relacionadas ao seu caso
                (LGPD / opt-out).
              </p>
              {!token && (
                <p className="text-xs text-red-400">
                  Link inválido. Use o link enviado na mensagem ou peça um novo ao escritório.
                </p>
              )}
              {msg && <p className="text-xs text-red-400">{msg}</p>}
              <button
                type="button"
                disabled={!token || estado === 'enviando'}
                onClick={() => void confirmar()}
                className="w-full py-3 rounded-xl text-sm font-bold disabled:opacity-50"
                style={{
                  background: 'rgba(239,68,68,0.15)',
                  color: '#FCA5A5',
                  border: '1px solid rgba(239,68,68,0.35)',
                }}
              >
                {estado === 'enviando' ? 'Registrando…' : 'Confirmar: parar de receber'}
              </button>
            </>
          )}
        </div>
      </main>
    </div>
  )
}

export default function PararWhatsAppPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-black text-gray-500 text-sm">
          Carregando…
        </div>
      }
    >
      <PararWhatsAppInner />
    </Suspense>
  )
}
