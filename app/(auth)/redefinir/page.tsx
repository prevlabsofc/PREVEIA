'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { motion } from 'framer-motion'
import { Lock, Loader2, CheckCircle, AlertCircle } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { mensagemErroAuth } from '@/lib/auth/auth-errors'
import {
  isErroLinkResetExpirado,
  MSG_RESET_LINK_EXPIRADO,
  pathRecuperarComEmail,
  RESET_LINK_TTL_MINUTES,
} from '@/lib/auth/reset-link'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

type Fase = 'checando' | 'ok' | 'expirado' | 'done'

function lerParamsAuthDaUrl(): {
  error?: string | null
  error_code?: string | null
  error_description?: string | null
} {
  if (typeof window === 'undefined') return {}
  const query = new URLSearchParams(window.location.search)
  let hashParams = new URLSearchParams()
  const rawHash = window.location.hash.replace(/^#/, '')
  if (rawHash) {
    hashParams = new URLSearchParams(rawHash)
  }
  return {
    error: query.get('error') || hashParams.get('error'),
    error_code: query.get('error_code') || hashParams.get('error_code'),
    error_description:
      query.get('error_description') || hashParams.get('error_description'),
  }
}

export default function RedefinirPage() {
  const router = useRouter()
  const [pwd, setPwd] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [msg, setMsg] = useState('')
  const [fase, setFase] = useState<Fase>('checando')
  const [emailRecuperar, setEmailRecuperar] = useState<string | null>(null)
  const [isLight, setIsLight] = useState(false)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let cancelled = false
    const urlErr = lerParamsAuthDaUrl()
    if (isErroLinkResetExpirado(urlErr)) {
      setFase('expirado')
      return
    }

    // Sessão de recovery: validade real = Email OTP Expiration no Supabase
    // (RESET_LINK_TTL_MINUTES só comunica na UI).
    async function checarSessao() {
      const {
        data: { session },
        error,
      } = await supabase.auth.getSession()
      if (cancelled) return
      if (error && isErroLinkResetExpirado({ message: error.message, code: error.code })) {
        setFase('expirado')
        return
      }
      if (session?.user) {
        setEmailRecuperar(session.user.email?.trim() || null)
        setFase('ok')
        return
      }

      // PKCE / hash ainda sendo processado pelo client
      await new Promise((r) => setTimeout(r, 800))
      if (cancelled) return
      const again = await supabase.auth.getSession()
      if (cancelled) return
      if (again.data.session?.user) {
        setEmailRecuperar(again.data.session.user.email?.trim() || null)
        setFase('ok')
        return
      }
      setFase('expirado')
    }

    void checarSessao()
    return () => {
      cancelled = true
    }
  }, [])

  const title = isLight ? '#18213A' : '#F5F0E6'
  const muted = isLight ? '#6B6457' : '#9CA3AF'
  const link = isLight ? '#A8770F' : '#D9A21B'
  const pageBg = isLight ? '#FBF7EE' : 'var(--bg-primary, #050505)'
  const cardBg = isLight ? '#FFFFFF' : '#16181D'
  const cardBorder = isLight ? '#EADFC4' : 'rgba(255,255,255,0.07)'
  const iconMuted = isLight ? '#8A8274' : '#666'
  const hrefNovoLink = pathRecuperarComEmail(emailRecuperar)

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setMsg('')
    if (pwd.length < 8) { setMsg('A senha deve ter no mínimo 8 caracteres.'); return }
    if (pwd !== confirm) { setMsg('As senhas não coincidem.'); return }
    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password: pwd })
    if (error) {
      if (isErroLinkResetExpirado({ message: error.message, code: error.code })) {
        setFase('expirado')
        setLoading(false)
        return
      }
      setMsg(mensagemErroAuth(error, 'redefinir'))
      setLoading(false)
      return
    }
    // Token de recovery fica inválido após updateUser (comportamento Auth).
    setFase('done')
    setLoading(false)
    setTimeout(() => router.push('/login'), 2500)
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
          {fase === 'checando' && (
            <div className="text-center py-6">
              <Loader2 size={36} className="animate-spin mx-auto mb-4" style={{ color: muted }} />
              <p className="text-sm" style={{ color: muted }}>Validando link...</p>
            </div>
          )}

          {fase === 'expirado' && (
            <div className="text-center">
              <AlertCircle size={48} color="#EF4444" className="mx-auto mb-4" />
              <h1 className="text-xl font-bold mb-2" style={{ color: title }}>Link expirado</h1>
              <p className="text-sm mb-6" style={{ color: muted }}>
                {MSG_RESET_LINK_EXPIRADO}. Se precisar, peça outro — é só digitar o e-mail de novo.
              </p>
              <Link
                href={hrefNovoLink}
                className="btn-gold w-full rounded-2xl font-bold text-sm flex items-center justify-center gap-2"
                style={{ height: 52 }}
              >
                Enviar novo link
              </Link>
              <Link href="/login" className="block text-sm mt-6" style={{ color: link }}>
                ← Voltar ao login
              </Link>
            </div>
          )}

          {fase === 'done' && (
            <div className="text-center">
              <CheckCircle size={48} color="#22C55E" className="mx-auto mb-4"/>
              <h1 className="text-xl font-bold mb-2" style={{ color: title }}>Senha redefinida!</h1>
              <p className="text-sm" style={{ color: muted }}>Redirecionando para o login...</p>
            </div>
          )}

          {fase === 'ok' && (
            <>
              <h1 className="text-xl font-bold mb-1 text-center" style={{ color: title }}>Nova senha</h1>
              <p className="text-center text-sm mb-8" style={{ color: muted }}>
                Defina sua nova senha de acesso (este link vale por {RESET_LINK_TTL_MINUTES} minutos)
              </p>
              <form onSubmit={handleSave} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: muted }}>Nova senha</label>
                  <div className="relative">
                    <Lock size={17} className="absolute left-4 top-1/2 -translate-y-1/2" style={{ color: iconMuted }}/>
                    <input type="password" value={pwd} onChange={e => setPwd(e.target.value)} placeholder="Mínimo 8 caracteres" required className="input-glass w-full pl-12 pr-4" style={{ height: 52 }}/>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: muted }}>Confirmar senha</label>
                  <div className="relative">
                    <Lock size={17} className="absolute left-4 top-1/2 -translate-y-1/2" style={{ color: iconMuted }}/>
                    <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} placeholder="Repita a senha" required className="input-glass w-full pl-12 pr-4" style={{ height: 52 }}/>
                  </div>
                </div>
                {msg && <p className="text-sm" style={{ color: '#EF4444' }}>{msg}</p>}
                <button type="submit" disabled={loading} className="btn-gold w-full rounded-2xl font-bold text-sm flex items-center justify-center gap-2" style={{ height: 52 }}>
                  {loading ? <><Loader2 size={18} className="animate-spin"/> Salvando...</> : 'Redefinir senha'}
                </button>
              </form>
            </>
          )}
        </GlassCard>
      </motion.div>
    </div>
  )
}
