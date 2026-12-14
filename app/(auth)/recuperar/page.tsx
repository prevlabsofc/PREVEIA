'use client'
import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { motion } from 'framer-motion'
import { Mail, ArrowLeft, Loader2, CheckCircle } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { mensagemErroAuth } from '@/lib/auth/auth-errors'
import {
  MSG_RESET_LINK_ENVIADO,
  RESET_LINK_TTL_MINUTES,
} from '@/lib/auth/reset-link'
import type { Database } from '@/lib/supabase/database.types'
import { TurnstileWidget } from '@/components/auth/TurnstileWidget'

const supabase = createBrowserClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

function RecuperarForm() {
  const searchParams = useSearchParams()
  const emailFromQuery = searchParams.get('email')?.trim() || ''
  const [email, setEmail] = useState(emailFromQuery)
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [isLight, setIsLight] = useState(false)
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (emailFromQuery) setEmail(emailFromQuery)
  }, [emailFromQuery])

  const title = isLight ? '#18213A' : '#F5F0E6'
  const muted = isLight ? '#6B6457' : '#9CA3AF'
  const link = isLight ? '#A8770F' : '#D9A21B'
  const pageBg = isLight ? '#FBF7EE' : 'var(--bg-primary, #050505)'
  const cardBg = isLight ? '#FFFFFF' : '#16181D'
  const cardBorder = isLight ? '#EADFC4' : 'rgba(255,255,255,0.07)'
  const iconMuted = isLight ? '#8A8274' : '#666'

  async function handleReset(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const gate = await fetch('/api/auth/verificar-turnstile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        turnstile_token: turnstileToken,
        contexto: 'recuperar',
      }),
    }).then((r) => r.json()).catch(() => ({ ok: true, skipped: true }))
    if (gate && gate.ok === false) {
      setError(gate.message || 'Verificação de segurança falhou.')
      setLoading(false)
      return
    }
    // Token/OTP do Supabase Auth — validade real = Email OTP Expiration (900s).
    // Ver RESET_LINK_TTL_MINUTES em lib/auth/reset-link.ts.
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/redefinir`,
    })
    if (err) { setError(mensagemErroAuth(err, 'recuperar')); setLoading(false); return }
    setSent(true)
    setLoading(false)
  }

  return (
    <div className="auth-page min-h-screen h-dvh w-full flex items-center justify-center relative overflow-hidden px-4" style={{ background: pageBg }}>
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isLight
            ? 'radial-gradient(ellipse 70% 60% at 50% 40%, rgba(168,119,15,0.06) 0%, transparent 65%)'
            : 'radial-gradient(ellipse 70% 60% at 50% 40%, rgba(212,175,55,0.1) 0%, transparent 65%)',
        }}
      />
      <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} className="relative z-10 w-full max-w-md">
        <GlassCard
          intensity={0.5}
          style={{
            padding: 44,
            borderRadius: 28,
            background: cardBg,
            border: `1px solid ${cardBorder}`,
            backdropFilter: 'none',
            WebkitBackdropFilter: 'none',
            boxShadow: isLight ? '0 1px 3px rgba(0,0,0,0.04)' : '0 20px 60px rgba(0,0,0,0.45)',
          }}
        >
          {sent ? (
            <div className="text-center">
              <CheckCircle size={48} color="#22C55E" className="mx-auto mb-4"/>
              <h1 className="text-xl font-bold mb-2" style={{ color: title }}>Email enviado!</h1>
              <p className="text-sm mb-2" style={{ color: muted }}>
                {MSG_RESET_LINK_ENVIADO}
              </p>
              <p className="text-sm mb-6" style={{ color: muted }}>
                Verifique a caixa de entrada e o spam. Se o link expirar, peça outro aqui.
              </p>
              <Link href="/login" className="text-sm" style={{ color: link }}>← Voltar ao login</Link>
            </div>
          ) : (
            <>
              <h1 className="text-xl font-bold mb-1 text-center" style={{ color: title }}>Recuperar senha</h1>
              <p className="text-center text-sm mb-8" style={{ color: muted }}>
                Digite seu email para receber o link (válido por {RESET_LINK_TTL_MINUTES} minutos)
              </p>
              <form onSubmit={handleReset} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: muted }}>Email</label>
                  <div className="relative">
                    <Mail size={17} className="absolute left-4 top-1/2 -translate-y-1/2" style={{ color: iconMuted }}/>
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="seu@email.com" required className="input-glass w-full pl-12 pr-4" style={{ height: 52 }}/>
                  </div>
                </div>
                <TurnstileWidget
                  onToken={setTurnstileToken}
                  theme={isLight ? 'light' : 'dark'}
                />
                {error && <p className="text-sm" style={{ color: '#EF4444' }}>{error}</p>}
                <button type="submit" disabled={loading} className="btn-gold w-full rounded-2xl font-bold text-sm flex items-center justify-center gap-2" style={{ height: 52 }}>
                  {loading ? <><Loader2 size={18} className="animate-spin"/> Enviando...</> : 'Enviar link de recuperação'}
                </button>
              </form>
              <Link href="/login" className="flex items-center justify-center gap-1 text-sm mt-6" style={{ color: muted }}>
                <ArrowLeft size={14}/> Voltar ao login
              </Link>
            </>
          )}
        </GlassCard>
      </motion.div>
    </div>
  )
}

export default function RecuperarPage() {
  return (
    <Suspense fallback={null}>
      <RecuperarForm />
    </Suspense>
  )
}
