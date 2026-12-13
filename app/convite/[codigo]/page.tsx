'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { createBrowserClient } from '@supabase/ssr'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  Building2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Phone,
  User,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton'
import { SelectCidadeUf } from '@/components/forms/SelectCidadeUf'
import { mensagemErroAuth, MSG_CREDENCIAIS } from '@/lib/auth/auth-errors'
import { mascaraWhatsApp, apenasDigitos } from '@/lib/mascaras-contato'
import { ehEmailDescartavel } from '@/lib/planos/anti-abuso'
import { TERMOS_VERSAO_ATUAL } from '@/lib/lgpd/constantes'
import { formatCountdown, OFFICE_INVITE_LINK_TTL_MINUTES } from '@/lib/office-invites'
import { OFFICE_STORAGE_KEY } from '@/lib/office-scope'
import type { Database } from '@/lib/supabase/database.types'

type ConviteInfo = {
  valido: boolean
  motivo?: string
  escritorio?: string | null
  office_id?: string | null
  cargo?: string | null
  convidado_por?: string | null
  expires_at?: string | null
  invite_type?: 'link' | 'email'
  email?: string | null
  validade_texto?: string | null
}

type Modo = 'login' | 'cadastro'

export default function ConvitePage() {
  const params = useParams()
  const codigo = useMemo(
    () => decodeURIComponent(String(params?.codigo || '')).trim(),
    [params],
  )

  const supabase = useMemo(
    () =>
      createBrowserClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      ),
    [],
  )

  const [loadingInfo, setLoadingInfo] = useState(true)
  const [info, setInfo] = useState<ConviteInfo | null>(null)
  const [sessionEmail, setSessionEmail] = useState<string | null>(null)
  const [sessionReady, setSessionReady] = useState(false)
  const [modo, setModo] = useState<Modo>('login')
  const [nowMs, setNowMs] = useState(Date.now())
  const [isLight, setIsLight] = useState(false)

  const [loginEmail, setLoginEmail] = useState('')
  const [loginPwd, setLoginPwd] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [form, setForm] = useState({
    name: '',
    email: '',
    whatsapp: '',
    cidade: '',
    estado: '',
    password: '',
    confirm: '',
  })
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmMulti, setConfirmMulti] = useState<{
    atual: string | null
    novo: string | null
  } | null>(null)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const title = isLight ? '#18213A' : '#F5F0E6'
  const muted = isLight ? '#6B6457' : '#9CA3AF'
  const officeGold = isLight ? '#A8770F' : '#D9A21B'
  const link = isLight ? '#A8770F' : '#D9A21B'
  const pageBg = isLight ? '#FBF7EE' : 'var(--bg-primary, #050505)'
  const cardBg = isLight ? '#FFFFFF' : '#16181D'
  const cardBorder = isLight ? '#EADFC4' : 'rgba(255,255,255,0.07)'
  const inviteBoxBg = isLight ? '#F3ECD8' : '#1C1F26'
  const inviteBoxBorder = isLight ? '#EADFC4' : 'rgba(255,255,255,0.1)'
  const divider = isLight ? '#EADFC4' : 'rgba(255,255,255,0.08)'
  const iconMuted = isLight ? '#8A8274' : '#666'

  const refreshSession = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    setSessionEmail(user?.email?.trim() || null)
    setSessionReady(true)
  }, [supabase])

  const carregarConvite = useCallback(async () => {
    if (!codigo) {
      setInfo({ valido: false, motivo: 'invalido' })
      setLoadingInfo(false)
      return
    }
    setLoadingInfo(true)
    try {
      const res = await fetch(`/api/validar-convite?codigo=${encodeURIComponent(codigo)}`)
      const data = (await res.json()) as ConviteInfo
      setInfo(data)
      if (data.email && data.invite_type === 'email') {
        setLoginEmail(data.email)
        setForm((f) => ({ ...f, email: data.email || f.email }))
      }
    } catch {
      setInfo({ valido: false, motivo: 'invalido' })
    } finally {
      setLoadingInfo(false)
    }
  }, [codigo])

  useEffect(() => {
    void carregarConvite()
    void refreshSession()
  }, [carregarConvite, refreshSession])

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      void refreshSession()
    })
    return () => subscription.unsubscribe()
  }, [supabase, refreshSession])

  useEffect(() => {
    if (info?.invite_type !== 'link' || !info.expires_at) return
    const t = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(t)
  }, [info?.invite_type, info?.expires_at])

  const emailMismatch = useMemo(() => {
    if (!sessionEmail || info?.invite_type !== 'email' || !info.email) return false
    return sessionEmail.toLowerCase() !== info.email.trim().toLowerCase()
  }, [sessionEmail, info])

  const countdown = useMemo(() => {
    if (!info?.expires_at) return null
    return formatCountdown(new Date(info.expires_at).getTime() - nowMs)
  }, [info?.expires_at, nowMs])

  async function trocarConta() {
    setBusy(true)
    setError('')
    await supabase.auth.signOut()
    setSessionEmail(null)
    setModo('login')
    setConfirmMulti(null)
    setBusy(false)
  }

  async function aceitar(opts?: { confirmarMulti?: boolean }) {
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/convites/aceitar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: codigo,
          confirmarMulti: Boolean(opts?.confirmarMulti),
        }),
      })
      const data = await res.json()
      if (data?.codigo === 'precisa_confirmar_multi') {
        setConfirmMulti({
          atual: data.escritorio_atual || null,
          novo: data.escritorio_novo || null,
        })
        setBusy(false)
        return
      }
      if (!data?.ok) {
        setError(data?.erro || 'Não foi possível aceitar o convite.')
        if (data?.codigo === 'email_mismatch') {
          /* aviso já no topo */
        }
        setBusy(false)
        return
      }

      try {
        localStorage.setItem(OFFICE_STORAGE_KEY, data.office_id)
      } catch {
        /* ignore */
      }
      window.location.href = '/ia'
    } catch {
      setError('Falha de rede ao aceitar o convite.')
      setBusy(false)
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { data, error: authErr } = await supabase.auth.signInWithPassword({
      email: loginEmail.trim(),
      password: loginPwd,
    })
    if (authErr) {
      setError(mensagemErroAuth(authErr, 'login'))
      setBusy(false)
      return
    }
    if (!data?.user) {
      setError(MSG_CREDENCIAIS)
      setBusy(false)
      return
    }
    setSessionEmail(data.user.email?.trim() || loginEmail.trim())
    setBusy(false)
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (form.password !== form.confirm) {
      setError('As senhas não coincidem.')
      return
    }
    if (form.password.length < 8) {
      setError('A senha deve ter no mínimo 8 caracteres.')
      return
    }
    if (apenasDigitos(form.whatsapp).length < 10) {
      setError('Informe um WhatsApp válido com DDD.')
      return
    }
    if (!form.estado || !form.cidade) {
      setError('Selecione estado e cidade.')
      return
    }
    if (!acceptTerms) {
      setError('Você precisa aceitar os termos.')
      return
    }
    if (ehEmailDescartavel(form.email.trim())) {
      setError(
        'E-mails temporários/descartáveis não são permitidos. Use um e-mail permanente.',
      )
      return
    }

    setBusy(true)
    const { data, error: signErr } = await supabase.auth.signUp({
      email: form.email.trim(),
      password: form.password,
    })
    if (signErr) {
      setError(mensagemErroAuth(signErr, 'registro'))
      setBusy(false)
      return
    }
    if (!data.user) {
      setError('Não foi possível criar a conta.')
      setBusy(false)
      return
    }

    const insertLawyer = {
      id: data.user.id,
      name: form.name.trim(),
      email: form.email.trim(),
      whatsapp: form.whatsapp,
      phone: form.whatsapp,
      cidade: form.cidade,
      estado: form.estado,
      plan: 'trial' as const,
      role: 'lawyer' as const,
      trial_expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
      docs_limit: 5,
      docs_trial_used: 0,
      onboarding_done: true,
      office_id: null as string | null,
      office_role: 'member',
      termos_versao: TERMOS_VERSAO_ATUAL,
      termos_aceito_em: new Date().toISOString(),
    }
    const { error: lawyerInsErr } = await supabase.from('lawyers').insert(insertLawyer)
    if (
      lawyerInsErr &&
      /termos_versao|termos_aceito|schema cache|Could not find/i.test(lawyerInsErr.message)
    ) {
      const { termos_versao: _v, termos_aceito_em: _e, ...semTermos } = insertLawyer
      await supabase.from('lawyers').insert(semTermos)
    }

    void fetch('/api/lgpd/aceite-termos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ versao: TERMOS_VERSAO_ATUAL }),
    }).catch(() => {})

    void fetch('/api/trial/registrar-ip', { method: 'POST' }).catch(() => {})

    setSessionEmail(data.user.email?.trim() || form.email.trim())
    setModo('login')
    setBusy(false)
  }

  const motivoMsg = (motivo?: string) => {
    if (motivo === 'expirado') return 'Este convite expirou.'
    if (motivo === 'usado') return 'Este convite já foi utilizado.'
    if (motivo === 'revogado') return 'Este convite foi revogado.'
    return 'Este convite é inválido ou não está mais disponível.'
  }

  return (
    <div
      className="auth-page min-h-screen h-dvh w-full flex items-center justify-center relative overflow-y-auto px-4 py-6"
      style={{ background: pageBg }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isLight
            ? 'radial-gradient(ellipse 70% 60% at 50% 30%, rgba(168,119,15,0.06) 0%, transparent 65%)'
            : 'radial-gradient(ellipse 70% 60% at 50% 30%, rgba(212,175,55,0.1) 0%, transparent 65%)',
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 w-full max-w-lg my-auto"
      >
        <GlassCard
          intensity={0.45}
          style={{
            padding: 36,
            borderRadius: 28,
            background: cardBg,
            border: `1px solid ${cardBorder}`,
            backdropFilter: 'none',
            WebkitBackdropFilter: 'none',
            boxShadow: isLight ? '0 1px 3px rgba(0,0,0,0.04)' : '0 20px 60px rgba(0,0,0,0.45)',
          }}
        >
          <div className="flex flex-col items-center mb-5">
            <div className="flex items-center gap-2.5 mb-2">
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.png"
                  alt="Marple"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              </div>
              <span className="text-2xl font-black">
                <span style={{ color: title }}>Mar</span>
                <span className="text-gradient-gold">ple</span>
              </span>
            </div>
          </div>

          {loadingInfo || !sessionReady ? (
            <div className="flex flex-col items-center gap-3 py-10">
              <Loader2 size={28} className="animate-spin" color={officeGold} />
              <p className="text-sm" style={{ color: muted }}>
                Verificando convite…
              </p>
            </div>
          ) : !info?.valido ? (
            <div className="text-center py-4">
              <div
                className="mb-4 p-4 rounded-xl"
                style={{
                  background: isLight ? 'rgba(239,68,68,0.06)' : 'rgba(239,68,68,0.08)',
                  border: '1px solid rgba(239,68,68,0.3)',
                }}
              >
                <p className="font-bold text-sm mb-1" style={{ color: '#DC2626' }}>
                  {motivoMsg(info?.motivo)}
                </p>
                <p className="text-xs" style={{ color: muted }}>
                  Peça um novo convite ao escritório.
                </p>
              </div>
              <Link href="/login" className="text-sm font-semibold" style={{ color: link }}>
                Ir para o login →
              </Link>
            </div>
          ) : (
            <>
              <div
                className="mb-5 p-4 rounded-xl"
                style={{
                  background: inviteBoxBg,
                  border: `1px solid ${inviteBoxBorder}`,
                }}
              >
                <div className="flex items-start gap-2.5">
                  <Building2 size={18} color={officeGold} className="mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-bold" style={{ color: title }}>
                      Você foi convidado para o escritório{' '}
                      <span style={{ color: officeGold }}>{info.escritorio || '—'}</span>
                    </p>
                    <p className="text-xs mt-1.5 leading-relaxed" style={{ color: muted }}>
                      {info.convidado_por
                        ? `Convidado por ${info.convidado_por}`
                        : 'Convite do escritório'}
                      {' · '}
                      Cargo: {info.cargo || 'Advogado'}
                    </p>
                    <p className="text-[11px] mt-1" style={{ color: muted }}>
                      {info.invite_type === 'link' ? (
                        countdown ? (
                          <>Validade do link: {countdown} restantes</>
                        ) : (
                          <>Convite por link · válido por {OFFICE_INVITE_LINK_TTL_MINUTES} min</>
                        )
                      ) : (
                        <>Convite por e-mail · válido até ser aceito</>
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {emailMismatch && (
                <div
                  className="mb-4 p-3 rounded-xl text-xs leading-relaxed"
                  style={{
                    background: isLight ? 'rgba(168,119,15,0.08)' : 'rgba(245,158,11,0.1)',
                    border: `1px solid ${isLight ? 'rgba(168,119,15,0.35)' : 'rgba(245,158,11,0.35)'}`,
                    color: isLight ? '#8A5A0A' : '#FBBF24',
                  }}
                >
                  Este convite foi enviado para {info.email}. Entre com essa conta ou peça um
                  novo convite.
                </div>
              )}

              {sessionEmail ? (
                <div className="space-y-4">
                  <p className="text-sm text-center" style={{ color: muted }}>
                    Entrando como{' '}
                    <span className="font-semibold" style={{ color: title }}>
                      {sessionEmail}
                    </span>
                  </p>

                  {confirmMulti && (
                    <div
                      className="p-3 rounded-xl text-xs"
                      style={{
                        background: inviteBoxBg,
                        border: `1px solid ${inviteBoxBorder}`,
                        color: title,
                      }}
                    >
                      Você já está em{' '}
                      <strong>{confirmMulti.atual || 'outro escritório'}</strong>. Entrar também
                      em <strong>{confirmMulti.novo || info.escritorio}</strong>?
                      <div className="flex gap-2 mt-3">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void aceitar({ confirmarMulti: true })}
                          className="btn-gold flex-1 py-2.5 rounded-xl text-sm font-bold"
                        >
                          Sim, entrar também
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmMulti(null)}
                          className="flex-1 py-2.5 rounded-xl text-sm"
                          style={{
                            border: `1px solid ${cardBorder}`,
                            color: link,
                          }}
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}

                  {!confirmMulti && (
                    <button
                      type="button"
                      disabled={busy || emailMismatch}
                      onClick={() => void aceitar()}
                      className="btn-gold w-full rounded-2xl font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                      style={{ height: 52 }}
                    >
                      {busy ? (
                        <>
                          <Loader2 size={18} className="animate-spin" /> Entrando…
                        </>
                      ) : (
                        'Aceitar e entrar no escritório'
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void trocarConta()}
                    className="w-full text-center text-sm py-2"
                    style={{ color: link }}
                  >
                    Não é você? Trocar de conta
                  </button>
                </div>
              ) : modo === 'login' ? (
                <div>
                  <h1 className="text-xl font-bold text-center mb-1" style={{ color: title }}>
                    Entrar para aceitar
                  </h1>
                  <p className="text-center text-sm mb-5" style={{ color: muted }}>
                    Use a conta que receberá o convite
                  </p>

                  <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium mb-1.5" style={{ color: muted }}>
                        EMAIL
                      </label>
                      <div className="relative">
                        <Mail
                          size={16}
                          className="absolute left-4 top-1/2 -translate-y-1/2"
                          style={{ color: iconMuted }}
                        />
                        <input
                          type="email"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          required
                          className="input-glass w-full pl-11 pr-4"
                          style={{ height: 48 }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <label className="text-xs font-medium" style={{ color: muted }}>
                          SENHA
                        </label>
                        <Link href="/recuperar" className="text-xs" style={{ color: link }}>
                          Esqueci a senha
                        </Link>
                      </div>
                      <div className="relative">
                        <Lock
                          size={16}
                          className="absolute left-4 top-1/2 -translate-y-1/2"
                          style={{ color: iconMuted }}
                        />
                        <input
                          type={showPwd ? 'text' : 'password'}
                          value={loginPwd}
                          onChange={(e) => setLoginPwd(e.target.value)}
                          required
                          className="input-glass w-full pl-11 pr-12"
                          style={{ height: 48 }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPwd(!showPwd)}
                          className="absolute right-4 top-1/2 -translate-y-1/2"
                          style={{ color: iconMuted }}
                          aria-label={showPwd ? 'Ocultar senha' : 'Mostrar senha'}
                        >
                          {showPwd ? <EyeOff size={17} /> : <Eye size={17} />}
                        </button>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="btn-gold w-full rounded-2xl font-bold text-sm flex items-center justify-center gap-2"
                      style={{ height: 50 }}
                    >
                      {busy ? (
                        <>
                          <Loader2 size={18} className="animate-spin" /> Entrando…
                        </>
                      ) : (
                        'Entrar'
                      )}
                    </button>
                  </form>

                  <div className="flex items-center gap-3 my-4">
                    <div className="flex-1 h-px" style={{ background: divider }} />
                    <span style={{ color: muted, fontSize: 12 }}>ou</span>
                    <div className="flex-1 h-px" style={{ background: divider }} />
                  </div>

                  <GoogleSignInButton
                    supabase={supabase}
                    onError={setError}
                    isLight={isLight}
                    inviteCode={codigo}
                    next={`/convite/${codigo}`}
                  />

                  <p className="text-center text-sm mt-5" style={{ color: muted }}>
                    Não tem conta?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setModo('cadastro')
                        setError('')
                      }}
                      className="font-semibold"
                      style={{ color: link }}
                    >
                      Criar conta
                    </button>
                  </p>
                </div>
              ) : (
                <div>
                  <h1 className="text-xl font-bold text-center mb-1" style={{ color: title }}>
                    Criar conta
                  </h1>
                  <p className="text-center text-sm mb-5" style={{ color: muted }}>
                    Depois você aceita o convite nesta mesma tela
                  </p>

                  <form onSubmit={handleRegister} className="space-y-3.5">
                    <div className="relative">
                      <User
                        size={16}
                        className="absolute left-4 top-1/2 -translate-y-1/2"
                        style={{ color: iconMuted }}
                      />
                      <input
                        value={form.name}
                        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        placeholder="Nome completo"
                        required
                        className="input-glass w-full pl-11 pr-4"
                        style={{ height: 46 }}
                      />
                    </div>
                    <div className="relative">
                      <Mail
                        size={16}
                        className="absolute left-4 top-1/2 -translate-y-1/2"
                        style={{ color: iconMuted }}
                      />
                      <input
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                        placeholder="E-mail"
                        required
                        className="input-glass w-full pl-11 pr-4"
                        style={{ height: 46 }}
                      />
                    </div>
                    <div className="relative">
                      <Phone
                        size={16}
                        className="absolute left-4 top-1/2 -translate-y-1/2"
                        style={{ color: iconMuted }}
                      />
                      <input
                        value={form.whatsapp}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, whatsapp: mascaraWhatsApp(e.target.value) }))
                        }
                        placeholder="WhatsApp"
                        required
                        className="input-glass w-full pl-11 pr-4"
                        style={{ height: 46 }}
                      />
                    </div>
                    <SelectCidadeUf
                      uf={form.estado}
                      cidade={form.cidade}
                      onUfChange={(estado) => setForm((f) => ({ ...f, estado }))}
                      onCidadeChange={(cidade) => setForm((f) => ({ ...f, cidade }))}
                      required
                    />
                    <div className="relative">
                      <Lock
                        size={16}
                        className="absolute left-4 top-1/2 -translate-y-1/2"
                        style={{ color: iconMuted }}
                      />
                      <input
                        type={showPwd ? 'text' : 'password'}
                        value={form.password}
                        onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                        placeholder="Senha (mín. 8)"
                        required
                        className="input-glass w-full pl-11 pr-12"
                        style={{ height: 46 }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd(!showPwd)}
                        className="absolute right-4 top-1/2 -translate-y-1/2"
                        style={{ color: iconMuted }}
                      >
                        {showPwd ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                    <div className="relative">
                      <Lock
                        size={16}
                        className="absolute left-4 top-1/2 -translate-y-1/2"
                        style={{ color: iconMuted }}
                      />
                      <input
                        type={showPwd ? 'text' : 'password'}
                        value={form.confirm}
                        onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))}
                        placeholder="Confirmar senha"
                        required
                        className="input-glass w-full pl-11 pr-4"
                        style={{ height: 46 }}
                      />
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acceptTerms}
                        onChange={(e) => setAcceptTerms(e.target.checked)}
                        style={{ accentColor: officeGold }}
                      />
                      <span className="text-xs" style={{ color: muted }}>
                        Li e aceito os{' '}
                        <Link href="/termos" target="_blank" style={{ color: link }}>
                          Termos
                        </Link>
                        , a{' '}
                        <Link href="/privacidade" target="_blank" style={{ color: link }}>
                          Privacidade
                        </Link>{' '}
                        e o{' '}
                        <Link href="/termos#dpa" target="_blank" style={{ color: link }}>
                          DPA
                        </Link>
                        .
                      </span>
                    </label>
                    <button
                      type="submit"
                      disabled={busy}
                      className="btn-gold w-full rounded-2xl font-bold text-sm flex items-center justify-center gap-2"
                      style={{ height: 50 }}
                    >
                      {busy ? (
                        <>
                          <Loader2 size={18} className="animate-spin" /> Criando…
                        </>
                      ) : (
                        'Criar conta'
                      )}
                    </button>
                  </form>

                  <p className="text-center text-sm mt-5" style={{ color: muted }}>
                    Já tem conta?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setModo('login')
                        setError('')
                      }}
                      className="font-semibold"
                      style={{ color: link }}
                    >
                      Entrar
                    </button>
                  </p>
                </div>
              )}
            </>
          )}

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
        </GlassCard>
      </motion.div>
    </div>
  )
}
