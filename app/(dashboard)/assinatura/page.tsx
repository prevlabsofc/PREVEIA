'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createBrowserClient } from '@supabase/ssr'
import { Check } from 'lucide-react'
import { FadeUp } from '@/components/motion/Stagger'
import { showToast } from '@/lib/ui/toast'
import { fetchJson } from '@/lib/http'
import {
  LIMITES_POR_PLANO,
  PLANOS_COMERCIAIS,
  beneficiosComerciaisDoPlano,
  normalizarPlano,
  precoAnualDoPlano,
  precoMensalDoPlano,
  type PlanoLimiteId,
} from '@/lib/planos/limites'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

const GOLD = '#D9A21B'
const TINTA = '#18213A'
const CREME = '#FBF7EE'

export default function AssinaturaPage() {
  const [lawyer, setLawyer] = useState<{
    plan?: string
    trial_expires_at?: string
    asaas_subscription_id?: string
    stripe_subscription_id?: string
  } | null>(null)
  const [planoEfetivoId, setPlanoEfetivoId] = useState<PlanoLimiteId | null>(null)
  const [planoEfetivoNome, setPlanoEfetivoNome] = useState<string | null>(null)
  const [anual, setAnual] = useState(false)
  const [pagamentos, setPagamentos] = useState<
    { plan?: string; amount?: number; created_at: string }[]
  >([])
  const [isLight, setIsLight] = useState(false)

  useEffect(() => {
    const check = () =>
      setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return
      const { data } = await supabase
        .from('lawyers')
        .select('*')
        .eq('id', user.id)
        .maybeSingle()
      setLawyer(data ? { plan: data.plan ?? undefined, trial_expires_at: data.trial_expires_at ?? undefined, stripe_subscription_id: data.stripe_subscription_id ?? undefined } : null)
      const { data: pays } = await supabase
        .from('payments')
        .select('*')
        .eq('lawyer_id', user.id)
        .order('created_at', { ascending: false })
        .limit(10)
      setPagamentos((pays || []) as unknown as { plan?: string; amount?: number; created_at: string }[])

      const consumo = await fetchJson<{
        plan?: string
        planNome?: string
        indisponivel?: boolean
      }>('/api/consumo', { toast: false, friendlyError: 'consumo' })
      if (consumo.ok && !consumo.data?.indisponivel) {
        const id = normalizarPlano(consumo.data.plan || data?.plan)
        setPlanoEfetivoId(id)
        setPlanoEfetivoNome(
          consumo.data.planNome || LIMITES_POR_PLANO[id]?.nome || id,
        )
      } else if (data?.plan) {
        const id = normalizarPlano(data.plan)
        setPlanoEfetivoId(id)
        setPlanoEfetivoNome(LIMITES_POR_PLANO[id]?.nome || id)
      }
    }
    void load()
  }, [])

  async function cancelarAssinatura() {
    if (
      !confirm(
        'Tem certeza que deseja cancelar? Você ainda terá acesso até o fim do período pago.',
      )
    )
      return
    const {
      data: { session },
    } = await supabase.auth.getSession()
    const res = await fetch('/api/cancelar-assinatura', {
      method: 'POST',
      headers: { Authorization: `Bearer ${session?.access_token}` },
    })
    const data = await res.json()
    if (data.ok)
      showToast(
        'Assinatura cancelada. Você ainda tem acesso até o fim do período.',
      )
    else showToast(data.error || 'Erro ao cancelar')
  }

  const trialDays = lawyer?.trial_expires_at
    ? Math.max(
        0,
        Math.ceil(
          (new Date(lawyer.trial_expires_at).getTime() - Date.now()) / 86400000,
        ),
      )
    : 0

  const textMain = isLight ? TINTA : '#fff'
  const textMuted = isLight ? '#5E5E5E' : '#888'
  const cardBg = isLight ? '#fff' : 'rgba(255,255,255,0.03)'
  const cardBorder = isLight ? '#E8E4D9' : 'rgba(255,255,255,0.08)'

  return (
    <div
      className="px-4 sm:px-6 py-5 max-w-6xl mx-auto"
      style={{ background: isLight ? CREME : 'transparent' }}
    >
      <div className="text-center mb-5">
        <h1
          className="text-2xl sm:text-3xl font-black mb-1"
          style={{ color: textMain }}
        >
          Escolha seu Plano
        </h1>
        <p style={{ color: textMuted, fontSize: 13 }}>
          {(planoEfetivoId || normalizarPlano(lawyer?.plan)) === 'trial'
            ? `Você está no trial — ${trialDays} dias restantes.`
            : `Plano atual: ${
                planoEfetivoNome ||
                LIMITES_POR_PLANO[
                  planoEfetivoId ||
                    normalizarPlano(lawyer?.plan) ||
                    'trial'
                ]?.nome ||
                lawyer?.plan
              }`}
        </p>

        <div className="flex items-center justify-center gap-3 mt-4">
          <span
            className="text-sm"
            style={{ color: anual ? textMuted : textMain }}
          >
            Mensal
          </span>
          <button
            type="button"
            onClick={() => setAnual(!anual)}
            className="w-11 h-6 rounded-full transition-all relative"
            style={{ background: anual ? GOLD : 'rgba(24,33,58,0.25)' }}
            aria-label="Alternar ciclo anual"
          >
            <div
              className="absolute top-1 w-4 h-4 rounded-full bg-white transition-all"
              style={{ left: anual ? 24 : 4 }}
            />
          </button>
          <span
            className="text-sm"
            style={{ color: anual ? textMain : textMuted }}
          >
            Anual
            <span
              className="ml-1.5 text-[10px] px-2 py-0.5 rounded-md font-bold"
              style={{
                background: isLight ? 'rgba(217,162,27,0.15)' : 'rgba(217,162,27,0.2)',
                color: GOLD,
              }}
            >
              2 meses grátis
            </span>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 mb-6 items-stretch">
        {PLANOS_COMERCIAIS.map((id, i) => {
          const L = LIMITES_POR_PLANO[id]
          const isAtual =
            (planoEfetivoId || normalizarPlano(lawyer?.plan)) === id
          const preco = anual ? precoAnualDoPlano(id) : precoMensalDoPlano(id)
          const features = beneficiosComerciaisDoPlano(id)
          const destaque = id === 'plus'
          const cicloQ = anual ? 'anual' : 'mensal'

          return (
            <FadeUp
              key={id}
              index={i}
              className="p-4 rounded-2xl flex flex-col h-full min-h-[340px]"
              style={{
                background: cardBg,
                border: `1.5px solid ${
                  isAtual ? GOLD : destaque ? 'rgba(217,162,27,0.45)' : cardBorder
                }`,
              }}
            >
              <div className="mb-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div
                    className="text-xs font-bold tracking-wide uppercase"
                    style={{ color: GOLD }}
                  >
                    {L.nome}
                  </div>
                  {isAtual && (
                    <span
                      className="text-[10px] px-2 py-0.5 rounded-md font-bold"
                      style={{
                        background: 'rgba(217,162,27,0.18)',
                        color: GOLD,
                      }}
                    >
                      Atual
                    </span>
                  )}
                </div>
                <div
                  className="text-2xl font-black leading-tight"
                  style={{ color: textMain }}
                >
                  R$ {preco.toLocaleString('pt-BR')}
                </div>
                <div className="text-xs mt-0.5" style={{ color: textMuted }}>
                  /{anual ? 'ano' : 'mês'}
                </div>
              </div>

              <div className="flex-1 space-y-1.5 mb-3">
                {features.map((f) => (
                  <div
                    key={f}
                    className="flex items-start gap-2 text-xs leading-snug"
                    style={{ color: isLight ? '#3A3A3A' : '#ccc' }}
                  >
                    <Check
                      size={12}
                      color={GOLD}
                      className="flex-shrink-0 mt-0.5"
                    />
                    {f}
                  </div>
                ))}
              </div>

              {isAtual ? (
                <div className="mt-auto space-y-2">
                  <button
                    type="button"
                    disabled
                    className="w-full py-2.5 rounded-xl text-sm font-bold opacity-60"
                    style={{
                      background: 'rgba(24,33,58,0.08)',
                      color: textMuted,
                      border: `1px solid ${cardBorder}`,
                    }}
                  >
                    Plano atual
                  </button>
                  {(lawyer?.asaas_subscription_id ||
                    lawyer?.stripe_subscription_id) && (
                    <button
                      type="button"
                      onClick={() => void cancelarAssinatura()}
                      className="w-full py-2 rounded-xl text-xs font-medium"
                      style={{
                        border: '1px solid rgba(239,68,68,0.35)',
                        color: '#EF4444',
                      }}
                    >
                      Cancelar assinatura
                    </button>
                  )}
                </div>
              ) : (
                <Link
                  href={`/checkout/${id}?ciclo=${cicloQ}`}
                  className="mt-auto w-full py-2.5 rounded-xl text-sm font-bold text-center transition-opacity hover:opacity-90"
                  style={{
                    background: GOLD,
                    color: TINTA,
                  }}
                >
                  Assinar
                </Link>
              )}
            </FadeUp>
          )
        })}
      </div>

      {pagamentos.length > 0 && (
        <div id="historico" className="mt-4 scroll-mt-24">
          <h3
            className="text-base font-bold mb-3"
            style={{ color: textMain }}
          >
            Histórico de pagamentos
          </h3>
          <div className="space-y-2">
            {pagamentos.map((p, i) => (
              <div
                key={i}
                className="flex items-center justify-between p-3 rounded-xl"
                style={{
                  background: cardBg,
                  border: `1px solid ${cardBorder}`,
                }}
              >
                <div>
                  <div
                    className="text-sm font-medium"
                    style={{ color: textMain }}
                  >
                    {p.plan || 'Assinatura'}
                  </div>
                  <div className="text-xs" style={{ color: textMuted }}>
                    {new Date(p.created_at).toLocaleDateString('pt-BR')}
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className="text-sm font-bold"
                    style={{ color: '#16A34A' }}
                  >
                    R${' '}
                    {((p.amount || 0) / 100).toLocaleString('pt-BR', {
                      minimumFractionDigits: 2,
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
