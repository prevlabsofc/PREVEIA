'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClientComponentClient } from '@/lib/supabase/client'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  User,
  Mail,
  Lock,
  Phone,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton'
import { SelectCidadeUf } from '@/components/forms/SelectCidadeUf'
import { mensagemErroAuth } from '@/lib/auth/auth-errors'
import { criarEscritorioParaDono } from '@/lib/criar-escritorio'
import { marcarPendenteOnboardingAtuacao, nomePadraoEscritorio } from '@/lib/escritorio'
import { mascaraWhatsApp, apenasDigitos } from '@/lib/mascaras-contato'
import { ehEmailDescartavel } from '@/lib/planos/anti-abuso'
import { TERMOS_VERSAO_ATUAL } from '@/lib/lgpd/constantes'
import type { TablesInsert } from '@/lib/supabase/database.types'
import { trackEvent } from '@/lib/analytics/client'
import { TurnstileWidget } from '@/components/auth/TurnstileWidget'

type ConviteStatus = 'nenhum' | 'verificando' | 'valido' | 'invalido'
type ConviteMotivo = 'invalido' | 'usado' | 'revogado' | 'expirado' | null

export default function RegistroPage() {
  const router = useRouter()
  const [conviteCode, setConviteCode] = useState('')
  const [conviteStatus, setConviteStatus] = useState<ConviteStatus>('nenhum')
  const [conviteMotivo, setConviteMotivo] = useState<ConviteMotivo>(null)
  const [escritorio, setEscritorio] = useState<string | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const c = (params.get('convite') || params.get('invite') || '').trim()
    // Links antigos /registro?convite=CODIGO → tela única /convite/[codigo]
    if (c) {
      router.replace(`/convite/${encodeURIComponent(c)}`)
      return
    }
    // Indicação Z4: ?ref= ou cookie marple_ref
    const refQ = (params.get('ref') || '').trim().toUpperCase()
    if (refQ) {
      try {
        document.cookie = `marple_ref=${encodeURIComponent(refQ)};path=/;max-age=${30 * 86400};samesite=lax`
      } catch {
        /* cookie opcional */
      }
    }
  }, [router])

  const supabase = createClientComponentClient()
  const [form, setForm] = useState({
    name: '',
    email: '',
    whatsapp: '',
    cidade: '',
    estado: '',
    password: '',
    confirm: '',
  })
  const [showPwd, setShowPwd] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [accept, setAccept] = useState(false)
  const [isLight, setIsLight] = useState(false)
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const convidado = conviteStatus === 'valido'
  const verificandoConvite = conviteStatus === 'verificando'
  const title = isLight ? '#18213A' : '#F5F0E6'
  const muted = isLight ? '#6B6457' : '#9CA3AF'
  const link = isLight ? '#A8770F' : '#D9A21B'
  const pageBg = isLight ? '#FBF7EE' : 'var(--bg-primary, #050505)'
  const cardBg = isLight ? '#FFFFFF' : '#16181D'
  const cardBorder = isLight ? '#EADFC4' : 'rgba(255,255,255,0.07)'
  const divider = isLight ? '#EADFC4' : 'rgba(255,255,255,0.08)'
  const inviteBoxBg = isLight ? '#F3ECD8' : '#1C1F26'
  const iconMuted = isLight ? '#8A8274' : '#666'

  function set(k: string, v: string) {
    setForm((f) => ({ ...f, [k]: v }))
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
    if (!accept) {
      setError('Você precisa aceitar os termos.')
      return
    }
    if (ehEmailDescartavel(form.email.trim())) {
      setError(
        'E-mails temporários/descartáveis não são permitidos no teste grátis. Use um e-mail permanente.',
      )
      return
    }
    setLoading(true)
    const gate = await fetch('/api/auth/verificar-turnstile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        turnstile_token: turnstileToken,
        contexto: 'registro',
      }),
    })
      .then((r) => r.json())
      .catch(() => ({ ok: true, skipped: true }))
    if (gate && gate.ok === false) {
      setError(gate.message || 'Verificação de segurança falhou.')
      setLoading(false)
      return
    }
    const { data, error: signErr } = await supabase.auth.signUp({
      email: form.email.trim(),
      password: form.password,
    })
    if (signErr) {
      setError(mensagemErroAuth(signErr, 'registro'))
      setLoading(false)
      return
    }
    if (data.user) {
      let officeRole = 'owner'
      const temConvite = Boolean(conviteCode && conviteStatus === 'valido')
      if (temConvite) {
        const revalidar = await fetch(
          `/api/validar-convite?codigo=${encodeURIComponent(conviteCode)}`
        )
          .then((r) => r.json())
          .catch(() => ({ valido: false, motivo: 'invalido' as const }))
        if (!revalidar?.valido) {
          setError(
            revalidar?.motivo === 'expirado'
              ? 'Este link de convite expirou. Peça um novo ao sócio fundador do escritório.'
              : 'Este convite não está mais válido.'
          )
          setLoading(false)
          setConviteStatus('invalido')
          setConviteMotivo(
            revalidar?.motivo === 'expirado' ||
              revalidar?.motivo === 'usado' ||
              revalidar?.motivo === 'revogado'
              ? revalidar.motivo
              : 'invalido'
          )
          return
        }
        officeRole = 'member'
      }
      // office_id fica nulo até criar/vincular em `offices` (modelo institucional).
      // Aceite LGPD: versão + data; IP via API (migration 20261222_U).
      const insertLawyer: TablesInsert<'lawyers'> = {
        id: data.user.id,
        name: form.name.trim(),
        email: form.email.trim(),
        whatsapp: form.whatsapp,
        phone: form.whatsapp,
        cidade: form.cidade,
        estado: form.estado,
        // TODO-INTEGRACAO: escolha de plano (pago) volta quando os pagamentos estiverem ativos.
        plan: 'trial',
        role: 'lawyer',
        trial_expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
        docs_limit: 5,
        docs_trial_used: 0,
        onboarding_done: true,
        office_id: null,
        office_role: officeRole,
        termos_versao: TERMOS_VERSAO_ATUAL,
        termos_aceito_em: new Date().toISOString(),
      }
      const { error: lawyerInsErr } = await supabase.from('lawyers').insert(insertLawyer)
      if (lawyerInsErr && /termos_versao|termos_aceito|schema cache|Could not find/i.test(lawyerInsErr.message)) {
        const { termos_versao: _v, termos_aceito_em: _e, ...semTermos } = insertLawyer
        await supabase.from('lawyers').insert(semTermos)
      }

      void fetch('/api/lgpd/aceite-termos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ versao: TERMOS_VERSAO_ATUAL }),
      }).catch(() => {})

      if (temConvite) {
        // Aceite SOMENTE via RPC SECURITY DEFINER (sem UPDATE direto em office_invites).
        const { data: aceito, error: aceitoErr } = await supabase.rpc(
          'accept_office_invite',
          { p_code: conviteCode },
        )
        const ok =
          aceito &&
          typeof aceito === 'object' &&
          !Array.isArray(aceito) &&
          (aceito as { ok?: boolean }).ok === true
        if (aceitoErr || !ok) {
          const msg =
            aceito &&
            typeof aceito === 'object' &&
            !Array.isArray(aceito) &&
            typeof (aceito as { error?: unknown }).error === 'string'
              ? String((aceito as { error: string }).error)
              : aceitoErr?.message || 'Não foi possível aceitar o convite.'
          setError(msg)
          setLoading(false)
          return
        }
      } else {
        await criarEscritorioParaDono(
          supabase,
          {
            id: data.user.id,
            name: form.name.trim(),
            email: form.email.trim(),
            cidade: form.cidade,
            estado: form.estado,
            phone: form.whatsapp,
            whatsapp: form.whatsapp,
            office_name: nomePadraoEscritorio(form.name.trim()),
          },
          {
            tipo_atuacao: 'autonomo',
            onboarding_escritorio_concluido: false,
          },
        )
      }

      void fetch('/api/trial/registrar-ip', { method: 'POST' }).then(async (r) => {
        if (r.status === 403) {
          const j = await r.json().catch(() => ({}))
          if (j.codigo === 'trial_ip_limite') {
            setError(
              j.message ||
                'Limite de contas de teste neste IP atingido neste mês (máx. 2).',
            )
          }
        }
      })

      fetch('/api/enviar-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: form.email.trim(),
          name: form.name.split(' ')[0],
          convidado: officeRole === 'member',
          escritorio,
        }),
      }).catch(() => {})

      trackEvent('cadastro', { com_convite: temConvite })
      if (temConvite) {
        trackEvent('convite_aceito', { via: 'registro' })
      }

      // Indicação Z4 (não conflita com convite de escritório)
      try {
        const params = new URLSearchParams(window.location.search)
        const cookieRef = document.cookie
          .split(';')
          .map((p) => p.trim())
          .find((p) => p.startsWith('marple_ref='))
          ?.split('=')[1]
        const codigoRef = (
          params.get('ref') ||
          (cookieRef ? decodeURIComponent(cookieRef) : '') ||
          ''
        )
          .trim()
          .toUpperCase()
        if (codigoRef.length >= 4) {
          void fetch('/api/indicacao/registrar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              codigo: codigoRef,
              dispositivoExtra: `${screen.width}x${screen.height}`,
            }),
          }).catch(() => {})
        }
      } catch {
        /* indicação opcional */
      }

      // Dono: só escolhe Autônomo ou Escritório (sem formulário). Convidado entra no escritório.
      if (!temConvite) marcarPendenteOnboardingAtuacao()
      router.push(temConvite ? '/ia' : '/onboarding')
    }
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
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="relative z-10 w-full max-w-lg my-auto"
      >
        <GlassCard
          intensity={0.4}
          style={{
            padding: 40,
            borderRadius: 28,
            background: cardBg,
            border: `1px solid ${cardBorder}`,
            backdropFilter: 'none',
            WebkitBackdropFilter: 'none',
            boxShadow: isLight ? '0 1px 3px rgba(0,0,0,0.04)' : '0 20px 60px rgba(0,0,0,0.45)',
          }}
        >
          {convidado && (
            <div
              className="mb-4 p-3.5 rounded-xl text-center"
              style={{
                background: inviteBoxBg,
                border: `1px solid ${cardBorder}`,
              }}
            >
              <div className="text-xs font-bold mb-1" style={{ color: link }}>
                {escritorio
                  ? `Você foi convidado por ${escritorio}`
                  : 'Você foi convidado por um escritório'}
              </div>
              <div className="text-[11px] leading-relaxed" style={{ color: muted }}>
                Sua conta já está incluída no plano do escritório — você não precisa contratar nada.
              </div>
            </div>
          )}
          {conviteStatus === 'invalido' && (
            <div
              className="mb-4 p-3.5 rounded-xl text-center"
              style={{
                background:
                  conviteMotivo === 'expirado'
                    ? 'rgba(239,68,68,0.08)'
                    : inviteBoxBg,
                border:
                  conviteMotivo === 'expirado'
                    ? '1px solid rgba(239,68,68,0.35)'
                    : `1px solid ${cardBorder}`,
              }}
            >
              <div
                className="text-xs font-bold mb-1"
                style={{ color: conviteMotivo === 'expirado' ? '#DC2626' : title }}
              >
                {conviteMotivo === 'expirado'
                  ? 'Convite expirado'
                  : conviteMotivo === 'usado'
                    ? 'Convite já utilizado'
                    : conviteMotivo === 'revogado'
                      ? 'Convite revogado'
                      : 'Convite indisponível'}
              </div>
              <div className="text-[11px] leading-relaxed" style={{ color: muted }}>
                {conviteMotivo === 'expirado'
                  ? 'Este link de convite expirou (válido por 10 minutos). Peça ao sócio fundador do escritório para gerar um novo convite. Você ainda pode criar sua conta no período de teste.'
                  : 'Este link de convite não está mais disponível. Você ainda pode criar sua conta normalmente e começar pelo período de teste.'}
              </div>
            </div>
          )}
          <div className="flex flex-col items-center mb-6">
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
            <p
              className="text-[11px] tracking-[0.2em] font-bold"
              style={{ color: link }}
            >
              INTELIGÊNCIA JURÍDICA PARA ADVOGADOS
            </p>
          </div>

          <h1 className="text-xl font-bold text-center mb-1" style={{ color: title }}>
            {convidado ? (
              <>
                Complete seu <span className="text-gradient-gold">cadastro</span>
              </>
            ) : verificandoConvite ? (
              <>
                Crie sua <span className="text-gradient-gold">conta</span>
              </>
            ) : (
              <>
                Crie sua conta <span className="text-gradient-gold">gratuita</span>
              </>
            )}
          </h1>
          <p className="text-center text-sm mb-6" style={{ color: muted }}>
            {convidado
              ? escritorio
                ? `Conta inclusa no plano de ${escritorio} · Sem cartão`
                : 'Conta inclusa no plano do escritório · Sem cartão'
              : verificandoConvite
                ? 'Verificando seu convite...'
                : '7 dias grátis · 5 petições · Sem cartão'}
          </p>

          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: muted }}>
                NOME COMPLETO
              </label>
              <div className="relative">
                <User
                  size={16}
                  className="absolute left-4 top-1/2 -translate-y-1/2"
                  style={{ color: iconMuted }}
                />
                <input
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                  placeholder="Maria da Silva"
                  required
                  className="input-glass w-full pl-11 pr-4"
                  style={{ height: 48 }}
                  spellCheck
                />
              </div>
            </div>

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
                  value={form.email}
                  onChange={(e) => set('email', e.target.value)}
                  placeholder="seu@email.com"
                  required
                  className="input-glass w-full pl-11 pr-4"
                  style={{ height: 48 }}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: muted }}>
                WHATSAPP
              </label>
              <div className="relative">
                <Phone
                  size={16}
                  className="absolute left-4 top-1/2 -translate-y-1/2"
                  style={{ color: iconMuted }}
                />
                <input
                  value={form.whatsapp}
                  onChange={(e) => set('whatsapp', mascaraWhatsApp(e.target.value))}
                  placeholder="(99) 99999-9999"
                  required
                  inputMode="tel"
                  className="input-glass w-full pl-11 pr-4"
                  style={{ height: 48 }}
                />
              </div>
            </div>

            <SelectCidadeUf
              uf={form.estado}
              cidade={form.cidade}
              onUfChange={(estado) => set('estado', estado)}
              onCidadeChange={(cidade) => set('cidade', cidade)}
              required
            />

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: muted }}>
                SENHA
              </label>
              <div className="relative">
                <Lock
                  size={16}
                  className="absolute left-4 top-1/2 -translate-y-1/2"
                  style={{ color: iconMuted }}
                />
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => set('password', e.target.value)}
                  placeholder="Mínimo 8 caracteres"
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

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: muted }}>
                CONFIRMAR SENHA
              </label>
              <div className="relative">
                <Lock
                  size={16}
                  className="absolute left-4 top-1/2 -translate-y-1/2"
                  style={{ color: iconMuted }}
                />
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={form.confirm}
                  onChange={(e) => set('confirm', e.target.value)}
                  placeholder="Repita a senha"
                  required
                  className="input-glass w-full pl-11 pr-4"
                  style={{ height: 48 }}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={accept}
                onChange={(e) => setAccept(e.target.checked)}
                style={{ accentColor: link }}
              />
              <span className="text-xs" style={{ color: muted }}>
                Li e aceito os{' '}
                <Link href="/termos" target="_blank" className="font-semibold" style={{ color: link }}>
                  Termos de Uso
                </Link>
                , a{' '}
                <Link
                  href="/privacidade"
                  target="_blank"
                  className="font-semibold"
                  style={{ color: link }}
                >
                  Política de Privacidade
                </Link>{' '}
                e o{' '}
                <Link href="/termos#dpa" target="_blank" className="font-semibold" style={{ color: link }}>
                  Acordo de Tratamento de Dados (DPA)
                </Link>
                .
              </span>
            </label>

            <TurnstileWidget
              onToken={setTurnstileToken}
              theme={isLight ? 'light' : 'dark'}
            />

            <button
              type="submit"
              disabled={loading || verificandoConvite}
              className="btn-gold w-full rounded-2xl font-bold text-sm flex items-center justify-center gap-2"
              style={{ height: 50 }}
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" /> Criando conta...
                </>
              ) : convidado ? (
                'Entrar no escritório'
              ) : (
                'Criar conta grátis'
              )}
            </button>
          </form>

          <div className="flex items-center gap-3 my-5">
            <div className="flex-1 h-px" style={{ background: divider }} />
            <span style={{ color: muted, fontSize: 12 }}>ou</span>
            <div className="flex-1 h-px" style={{ background: divider }} />
          </div>

          <GoogleSignInButton
            supabase={supabase}
            onError={setError}
            isLight={isLight}
            label="Entrar com Google"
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

          <p className="text-center text-sm mt-5" style={{ color: muted }}>
            Já tem conta?{' '}
            <Link href="/login" prefetch={false} className="font-semibold" style={{ color: link }}>
              Entrar →
            </Link>
          </p>
        </GlassCard>
      </motion.div>
    </div>
  )
}
