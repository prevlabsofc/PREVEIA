'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { createBrowserClient } from '@supabase/ssr'
import { AnimatePresence, motion } from 'framer-motion'
import { Eye, EyeOff, Loader2, AlertCircle, Mail, Lock } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton'
import { AuthSplitLayout, useAuthTheme } from '@/components/auth/AuthSplitLayout'
import { logAudit } from '@/lib/audit'
import { MSG_CREDENCIAIS, mensagemErroAuth } from '@/lib/auth/auth-errors'
import { postLoginPath } from '@/lib/auth/super-admin'
import { clearPanelPreference } from '@/lib/auth/panel-preference'

export default function LoginPage() {
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const isLight = useAuthTheme()

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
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
    const { data, error: authErr } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    console.log('Auth result:', { user: data?.user?.id, error: authErr?.message, code: authErr?.code, status: authErr?.status, name: authErr?.name })
    if (authErr) {
      setError(mensagemErroAuth(authErr, 'login'))
      setLoading(false)
      return
    }
    if (!data?.user) {
      setError(MSG_CREDENCIAIS)
      setLoading(false)
      return
    }
    const { data: lawyer, error: lawyerErr } = await supabase
      .from('lawyers')
      .select('role, is_super_admin, onboarding_done')
      .eq('id', data.user.id)
      .maybeSingle()
    console.log('Lawyer:', { role: lawyer?.role, onboarding: lawyer?.onboarding_done, id: data?.user?.id })
    if (lawyerErr) console.error('lawyers query:', null, lawyerErr)
    await logAudit('LOGIN', 'auth', { email: email.trim() })
    clearPanelPreference()
    window.location.href = postLoginPath(lawyer)
  }

  return (
    <AuthSplitLayout>
      <GlassCard
        gold
        intensity={0.6}
        style={{ padding: 40, borderRadius: 28, border: isLight ? '1px solid #EDEDED' : undefined }}
      >
        <div className="flex flex-col items-center mb-7">
          <h1 className="text-2xl font-bold text-center mb-1" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
            Bem-vindo de volta
          </h1>
          <p className="text-center text-sm" style={{ color: isLight ? '#5E5E5E' : '#777' }}>
            Entre na sua conta para continuar
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="block text-sm font-medium mb-2" style={{ color: isLight ? '#5E5E5E' : '#bbb' }}>
              Email
            </label>
            <div className="relative">
              <Mail size={17} className="absolute left-4 top-1/2 -translate-y-1/2" style={{ color: '#666' }} />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                required
                className="input-glass w-full pl-12 pr-4 text-sm"
                style={{ height: 52 }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-sm font-medium" style={{ color: isLight ? '#5E5E5E' : '#bbb' }}>
                Senha
              </label>
              <Link href="/recuperar" className="text-xs" style={{ color: '#D4AF37' }}>
                Esqueci a senha
              </Link>
            </div>
            <div className="relative">
              <Lock size={17} className="absolute left-4 top-1/2 -translate-y-1/2" style={{ color: '#666' }} />
              <input
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="input-glass w-full pl-12 pr-12 text-sm"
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
              'Entrar'
            )}
          </button>
        </form>

        <div className="flex items-center gap-3 my-6">
          <div className="flex-1 h-px" style={{ background: isLight ? '#EDEDED' : 'rgba(255,255,255,0.08)' }} />
          <span style={{ color: isLight ? '#888' : '#555', fontSize: 12 }}>ou</span>
          <div className="flex-1 h-px" style={{ background: isLight ? '#EDEDED' : 'rgba(255,255,255,0.08)' }} />
        </div>

        <GoogleSignInButton
          supabase={supabase}
          onError={setError}
          isLight={isLight}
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

        <p className="text-center text-sm mt-6" style={{ color: isLight ? '#5E5E5E' : '#777' }}>
          Não tem conta?{' '}
          <Link href="/registro" className="font-semibold" style={{ color: '#D4AF37' }}>
            Criar conta grátis →
          </Link>
        </p>
      </GlassCard>
    </AuthSplitLayout>
  )
}
