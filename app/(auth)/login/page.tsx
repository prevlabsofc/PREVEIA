'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { createClientComponentClient } from '@/lib/supabase/client'
import { motion, AnimatePresence } from 'framer-motion'
import { Eye, EyeOff, Loader2, AlertCircle, Mail, Lock } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton'
import { logAudit } from '@/lib/audit'
import { MSG_CREDENCIAIS, mensagemErroAuth } from '@/lib/auth/auth-errors'
import { resolvePostLoginPath } from '@/lib/auth/post-login'
import { clearPanelPreference } from '@/lib/auth/panel-preference'
import { trackEvent } from '@/lib/analytics/client'
import { TurnstileWidget } from '@/components/auth/TurnstileWidget'

export default function LoginPage() {
  const supabase = createClientComponentClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [isLight, setIsLight] = useState(false)
  const [nextPath, setNextPath] = useState<string | undefined>(undefined)
  const [exigeTurnstile, setExigeTurnstile] = useState(false)
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)
  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    // Erros retornados pelo redirect OAuth (provider desabilitado, acesso negado, etc.)
    const params = new URLSearchParams(window.location.search)
    const n = params.get('next')
    if (n && n.startsWith('/') && !n.startsWith('//')) setNextPath(n)
    const oauthErr = params.get('error_description') || params.get('error')
    if (oauthErr) {
      const decoded = decodeURIComponent(oauthErr.replace(/\+/g, ' '))
      setError(
        /provider|not enabled|unsupported/i.test(decoded)
          ? 'Login com Google ainda não está disponível. O administrador precisa configurar o provedor Google no painel do Supabase (Authentication → Providers → Google).'
          : decoded,
      )
    }
  }, [])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const emailNorm = email.trim()

    if (exigeTurnstile) {
      const gate = await fetch('/api/auth/login-gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailNorm,
          acao: 'verificar',
          turnstile_token: turnstileToken,
        }),
      }).then((r) => r.json()).catch(() => null)
      if (gate && gate.ok === false) {
        setError(gate.message || 'Verificação de segurança falhou.')
        setLoading(false)
        return
      }
    }

    const { data, error: authErr } = await supabase.auth.signInWithPassword({
      email: emailNorm,
      password,
    })
    console.log('Auth result:', { user: data?.user?.id, error: authErr?.message, code: authErr?.code, status: authErr?.status, name: authErr?.name })
    if (authErr) {
      const falha = await fetch('/api/auth/login-gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailNorm, acao: 'falha' }),
      }).then((r) => r.json()).catch(() => null)
      if (falha?.exige_turnstile) setExigeTurnstile(true)
      setError(mensagemErroAuth(authErr, 'login'))
      setLoading(false)
      return
    }
    if (!data?.user) {
      setError(MSG_CREDENCIAIS)
      setLoading(false)
      return
    }
    void fetch('/api/auth/login-gate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailNorm, acao: 'sucesso' }),
    }).catch(() => {})
    const { data: lawyer, error: lawyerErr } = await supabase
      .from('lawyers')
      .select('role, is_super_admin, onboarding_done')
      .eq('id', data.user.id)
      .maybeSingle()
    console.log('Lawyer:', { role: lawyer?.role, onboarding: lawyer?.onboarding_done, id: data?.user?.id })
    if (lawyerErr) console.error('lawyers query:', null, lawyerErr)
    await logAudit('LOGIN', 'auth', { email: email.trim() })
    trackEvent('login', { metodo: 'password' })
    // Novo login: limpa preferência anterior para o seletor /escolha funcionar de novo.
    clearPanelPreference()
    const nextParam = new URLSearchParams(window.location.search).get('next')
    // ?next= interno respeitado; senão /dashboard. onboarding_done não bloqueia.
    window.location.href = resolvePostLoginPath({ lawyer, next: nextParam })
  }

  const title = isLight ? '#18213A' : '#F5F0E6'
  const muted = isLight ? '#6B6457' : '#9CA3AF'
  const link = isLight ? '#A8770F' : '#D9A21B'
  const pageBg = isLight ? '#FBF7EE' : 'var(--bg-primary, #050505)'
  const cardBg = isLight ? '#FFFFFF' : '#16181D'
  const cardBorder = isLight ? '#EADFC4' : 'rgba(255,255,255,0.07)'
  const divider = isLight ? '#EADFC4' : 'rgba(255,255,255,0.08)'

  return (
    <div
      className="auth-page min-h-screen h-dvh w-full flex items-center justify-center relative overflow-hidden px-4"
      style={{ background: pageBg }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isLight
            ? 'radial-gradient(ellipse 70% 60% at 50% 40%, rgba(168,119,15,0.06) 0%, transparent 65%)'
            : 'radial-gradient(ellipse 70% 60% at 50% 40%, rgba(212,175,55,0.1) 0%, transparent 65%)',
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="relative z-10 w-full max-w-md"
      >
        <GlassCard
          intensity={0.6}
          style={{
            padding: 'clamp(24px, 6vw, 44px)',
            borderRadius: 28,
            background: cardBg,
            border: `1px solid ${cardBorder}`,
            backdropFilter: 'none',
            WebkitBackdropFilter: 'none',
            boxShadow: isLight ? '0 1px 3px rgba(0,0,0,0.04)' : '0 20px 60px rgba(0,0,0,0.45)',
          }}
        >
          <div className="flex flex-col items-center mb-8">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.2, type: 'spring' }}
              className="flex items-center gap-2.5 mb-3"
            >
              <div style={{ width: 44, height: 44, borderRadius: 12, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logo.png" alt="Marple" style={{ width: '100%', height: '100%', objectFit: 'contain' }}/>
              </div>
              <span className="text-2xl font-black">
                <span style={{ color: title }}>Mar</span>
                <span className="text-gradient-gold">ple</span>
              </span>
            </motion.div>
            <p style={{ color: muted, fontSize: 13 }}>Inteligência Jurídica com IA</p>
          </div>

          <h1 className="text-2xl font-bold text-center mb-1" style={{ color: title }}>Bem-vindo de volta</h1>
          <p className="text-center text-sm mb-8" style={{ color: muted }}>
            Entre na sua conta para continuar
          </p>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: muted }}>
                Email
              </label>
              <div className="relative">
                <Mail
                  size={17}
                  className="absolute left-4 top-1/2 -translate-y-1/2"
                  style={{ color: '#666' }}
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  required
                  className="input-glass w-full pl-12 pr-4"
                  style={{ height: 52 }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium" style={{ color: muted }}>
                  Senha
                </label>
                <Link href="/recuperar" className="text-xs" style={{ color: link }}>
                  Esqueci a senha
                </Link>
              </div>
              <div className="relative">
                <Lock
                  size={17}
                  className="absolute left-4 top-1/2 -translate-y-1/2"
                  style={{ color: '#666' }}
                />
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Sua senha"
                  required
                  className="input-glass w-full pl-12 pr-12"
                  style={{ height: 52 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(!showPwd)}
                  className="absolute right-4 top-1/2 -translate-y-1/2"
                  style={{ color: '#666' }}
                  aria-label={showPwd ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPwd ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {exigeTurnstile && (
              <TurnstileWidget
                onToken={setTurnstileToken}
                theme={isLight ? 'light' : 'dark'}
              />
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-gold w-full rounded-2xl font-bold text-sm flex items-center justify-center gap-2"
              style={{ height: 52 }}
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" /> Entrando...
                </>
              ) : (
                'Entrar na plataforma'
              )}
            </button>
          </form>

          <div className="flex items-center gap-3 my-6">
            <div className="flex-1 h-px" style={{ background: divider }} />
            <span style={{ color: muted, fontSize: 12 }}>ou</span>
            <div className="flex-1 h-px" style={{ background: divider }} />
          </div>

          {/* Google OAuth: Client ID/Secret só no painel Supabase (Auth → Providers → Google). */}
          <GoogleSignInButton
            supabase={supabase}
            onError={setError}
            isLight={isLight}
            next={nextPath}
          />

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-center gap-2 p-3 rounded-xl mt-4"
                style={{
                  background: 'rgba(239,68,68,0.1)',
                  border: '1px solid rgba(239,68,68,0.25)',
                }}
              >
                <AlertCircle size={16} color="#EF4444" />
                <span style={{ color: '#EF4444', fontSize: 13 }}>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <p className="text-center text-sm mt-6" style={{ color: muted }}>
            Não tem conta?{' '}
            <Link href="/registro" prefetch={false} className="font-semibold" style={{ color: link }}>
              Criar conta grátis →
            </Link>
          </p>
        </GlassCard>
      </motion.div>
    </div>
  )
}
