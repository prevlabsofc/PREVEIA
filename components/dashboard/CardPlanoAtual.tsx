'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Sparkles,
  TrendingUp,
  TrendingDown,
  Users,
  Clock,
  AlertTriangle,
  ArrowRight,
  CreditCard,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { AreaChart, Area, ResponsiveContainer, Tooltip } from 'recharts'
import type { CotaConsumoResumo } from '@/lib/planos/cota'
import {
  fetchConsumoComLimite,
  resetConsumoTentativas,
} from '@/lib/planos/consumo-fetch'
import { LIMITES_POR_PLANO, normalizarPlano } from '@/lib/planos/limites'

type ConsumoApi = CotaConsumoResumo & {
  usado?: number
  limite?: number
  ilimitado?: boolean
}

interface Doc {
  id: string
  created_at: string
}

interface Membro {
  id: string
  name: string
}

interface Lawyer {
  plan?: string | null
  docs_limit?: number | null
  docs_trial_used?: number | null
  trial_expires_at?: string | null
  [key: string]: unknown
}

interface Props {
  lawyer: Lawyer | null
  docs: Doc[]
  membros: Membro[]
  isLight: boolean
  /** Fonte única do dashboard (dashboard_resumo / metricas) — evita "0" vs "+N". */
  peticoesEsteMes?: number
  tempoEconomizadoHoras?: number
}

function planLabel(plan: string | null | undefined): string {
  if (!plan) return 'Gratuito'
  const id = normalizarPlano(plan)
  return LIMITES_POR_PLANO[id]?.nome ?? plan
}

export function CardPlanoAtual({
  lawyer,
  docs,
  membros,
  isLight,
  peticoesEsteMes,
  tempoEconomizadoHoras,
}: Props) {
  const hoje = new Date()
  const anoAtual = hoje.getFullYear()
  const mesAtual = hoje.getMonth()

  const [consumo, setConsumo] = useState<ConsumoApi | null>(null)

  useEffect(() => {
    let cancelled = false
    async function carregar(force = false) {
      try {
        const result = await fetchConsumoComLimite('card-plano', { force })
        if (!result || cancelled) return
        if (!result.ok || result.data?.indisponivel) return
        setConsumo(result.data as ConsumoApi)
      } catch {
        /* mantém fallback */
      }
    }
    void carregar(false)
    function onRefresh() {
      resetConsumoTentativas('card-plano')
      void carregar(true)
    }
    window.addEventListener('marple:consumo-refresh', onRefresh)
    return () => {
      cancelled = true
      window.removeEventListener('marple:consumo-refresh', onRefresh)
    }
  }, [])

  // Counts por mês
  const docsEsteMes = docs.filter((d) => {
    const dt = new Date(d.created_at)
    return dt.getFullYear() === anoAtual && dt.getMonth() === mesAtual
  }).length

  const docsUltMes = docs.filter((d) => {
    const dt = new Date(d.created_at)
    const mesRef = mesAtual === 0 ? 11 : mesAtual - 1
    const anoRef = mesAtual === 0 ? anoAtual - 1 : anoAtual
    return dt.getFullYear() === anoRef && dt.getMonth() === mesRef
  }).length

  const percentChange =
    docsUltMes > 0
      ? Math.round(((docsEsteMes - docsUltMes) / docsUltMes) * 100)
      : docsEsteMes > 0
        ? 100
        : 0

  // Prioridade: métricas do dashboard_resumo (mesma fonte dos cards superiores).
  const peticoesMesExibicao =
    typeof peticoesEsteMes === 'number'
      ? peticoesEsteMes
      : docsEsteMes

  const tempoEconomizadoH =
    typeof tempoEconomizadoHoras === 'number'
      ? tempoEconomizadoHoras
      : peticoesMesExibicao * 2

  // Plano — mesma fonte que ConsumoSidebar (/api/consumo → obterResumoCota)
  const planKey = consumo?.plan ?? lawyer?.plan ?? null
  const planId = normalizarPlano(planKey)
  const planNome = consumo?.planNome || planLabel(planKey)
  const docsLimit =
    consumo?.peticoes?.limite ?? consumo?.limite ?? LIMITES_POR_PLANO[planId].peticoes
  const docsUsed = peticoesMesExibicao
  const unlimited =
    Boolean(consumo?.ilimitado) || planId === 'enterprise'
  const usagePct = unlimited
    ? 0
    : Math.min(Math.round((docsUsed / (docsLimit || 1)) * 100), 100)
  const nearLimit = !unlimited && usagePct >= 80
  const maxUsers = LIMITES_POR_PLANO[planId].maxUsuariosAtivos

  // Sparkline últimos 30 dias
  const sparklineData = Array.from({ length: 30 }).map((_, i) => {
    const d = new Date(hoje)
    d.setDate(hoje.getDate() - (29 - i))
    const dateStr = d.toDateString()
    return {
      dia: i,
      v: docs.filter((doc) => new Date(doc.created_at).toDateString() === dateStr).length,
    }
  })
  const hasSparkline = sparklineData.some((d) => d.v > 0)

  // Cores
  const textMain = isLight ? '#1E1E1E' : '#fff'
  const textMuted = isLight ? '#6B7280' : '#9ca3af'
  const cellBg = isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.04)'
  const divider = isLight ? '#F0D890' : 'rgba(212,175,55,0.15)'
  const borderSub = isLight ? '#EDEDED' : 'rgba(255,255,255,0.08)'

  return (
    <GlassCard
      gold
      intensity={0.5}
      style={{ padding: 20, height: '100%', display: 'flex', flexDirection: 'column' }}
    >
      {/* Cabeçalho */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Sparkles size={16} color="#D4AF37" />
          <h3 className="font-bold text-sm" style={{ color: textMain }}>
            Plano Atual
          </h3>
        </div>
        <span
          className="text-[9px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider"
          style={{ background: 'rgba(212,175,55,0.2)', color: '#D4AF37' }}
        >
          {planNome}
        </span>
      </div>

      {/* Aviso âmbar perto do limite */}
      {nearLimit && !unlimited && (
        <div
          className="flex items-center gap-2 px-3 py-2 rounded-xl mb-3 text-xs font-medium"
          style={{
            background: 'rgba(245,158,11,0.10)',
            border: '1px solid rgba(245,158,11,0.3)',
            color: '#F59E0B',
          }}
        >
          <AlertTriangle size={13} className="flex-shrink-0" />
          <span className="flex-1">Você usou {usagePct}% do plano</span>
          <Link href="/assinatura" className="font-bold underline underline-offset-2 hover:opacity-80">
            Fazer upgrade
          </Link>
        </div>
      )}

      {/* Barra de uso ou "Ilimitado" */}
      {unlimited ? (
        <div className="mb-3 text-xs" style={{ color: textMuted }}>
          <span style={{ color: '#D4AF37', fontWeight: 700 }}>Uso ilimitado</span>
          {' · '}
          {docsUsed} petições este mês
        </div>
      ) : (
        <div className="mb-3">
          <div className="flex justify-between text-[11px] mb-1.5">
            <span style={{ color: textMuted }}>Uso este mês</span>
            <span className="font-bold" style={{ color: textMain }}>
              {docsUsed}/{docsLimit} petições
            </span>
          </div>
          <div
            className="w-full h-2 rounded-full"
            style={{ background: isLight ? '#F0E8D0' : 'rgba(255,255,255,0.06)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${usagePct}%`,
                background: nearLimit
                  ? 'linear-gradient(90deg, #F59E0B, #FBBF24)'
                  : 'linear-gradient(90deg, #D4AF37, #F0D060)',
              }}
            />
          </div>
        </div>
      )}

      {/* Grid 2×2 de métricas */}
      <div className="grid grid-cols-2 gap-2 mb-3">
        {/* Petições este mês */}
        <div className="p-2.5 rounded-xl" style={{ background: cellBg }}>
          <div className="text-[10px] mb-1" style={{ color: textMuted }}>
            Este mês
          </div>
          <div className="font-bold text-lg leading-tight" style={{ color: textMain }}>
            {peticoesMesExibicao}
          </div>
          <div
            className="flex items-center gap-1 text-[10px] mt-0.5"
            style={{ color: percentChange >= 0 ? '#22C55E' : '#EF4444' }}
          >
            {percentChange >= 0 ? (
              <TrendingUp size={10} />
            ) : (
              <TrendingDown size={10} />
            )}
            {percentChange >= 0 ? '+' : ''}
            {percentChange}% vs mês ant.
          </div>
        </div>

        {/* Tempo economizado */}
        <div className="p-2.5 rounded-xl" style={{ background: cellBg }}>
          <div className="text-[10px] mb-1" style={{ color: textMuted }}>
            Tempo economizado
          </div>
          <div className="font-bold text-lg leading-tight" style={{ color: textMain }}>
            {tempoEconomizadoH}h
          </div>
          <div className="flex items-center gap-1 text-[10px] mt-0.5" style={{ color: textMuted }}>
            <Clock size={10} />
            ~2h por petição gerada
          </div>
        </div>

        {/* Equipe */}
        <div className="p-2.5 rounded-xl" style={{ background: cellBg }}>
          <div className="text-[10px] mb-1" style={{ color: textMuted }}>
            Equipe
          </div>
          <div className="font-bold text-lg leading-tight" style={{ color: textMain }}>
            {membros.length}
          </div>
          <div className="flex items-center gap-1 text-[10px] mt-0.5" style={{ color: textMuted }}>
            <Users size={10} />
            {maxUsers !== null ? (
              `de ${maxUsers} usuários`
            ) : (
              <span style={{ color: '#D4AF37' }}>Ilimitado</span>
            )}
          </div>
        </div>

        {/* Próxima cobrança */}
        <div className="p-2.5 rounded-xl" style={{ background: cellBg }}>
          <div className="text-[10px] mb-1" style={{ color: textMuted }}>
            Próx. cobrança
          </div>
          <div className="flex items-center gap-1 text-[10px]" style={{ color: textMain }}>
            <CreditCard size={10} style={{ color: textMuted, flexShrink: 0 }} />
            <span>—</span>
          </div>
          <div className="text-[9px] mt-0.5">
            <Link
              href="/assinatura"
              className="underline underline-offset-1 hover:opacity-80"
              style={{ color: '#D4AF37' }}
            >
              Ver faturas →
            </Link>
          </div>
        </div>
      </div>

      {/* Sparkline */}
      {hasSparkline && (
        <div
          className="mb-3 pt-3"
          style={{ borderTop: `1px solid ${divider}` }}
        >
          <div className="text-[10px] mb-2" style={{ color: textMuted }}>
            Petições — últimos 30 dias
          </div>
          <ResponsiveContainer width="100%" height={44}>
            <AreaChart data={sparklineData} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
              <defs>
                <linearGradient id="cardPlanGold" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#D4AF37" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#D4AF37" stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area
                type="monotone"
                dataKey="v"
                stroke="#D4AF37"
                strokeWidth={1.5}
                fill="url(#cardPlanGold)"
                dot={false}
                activeDot={{ r: 3, fill: '#D4AF37' }}
              />
              <Tooltip
                contentStyle={{
                  background: 'rgba(20,18,10,0.95)',
                  border: '1px solid rgba(212,175,55,0.3)',
                  borderRadius: 8,
                  fontSize: 11,
                  color: '#fff',
                  padding: '4px 8px',
                }}
                formatter={(v: number) => [v, 'petições']}
                labelFormatter={() => ''}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Botões */}
      <div className="flex gap-2 mt-auto pt-1">
        <Link
          href="/assinatura"
          className="flex-1 text-center text-xs py-2.5 rounded-xl font-bold transition-all hover:brightness-110"
          style={{
            background: 'rgba(212,175,55,0.15)',
            color: '#D4AF37',
            border: '1px solid rgba(212,175,55,0.3)',
          }}
        >
          Gerenciar plano
        </Link>
        <Link
          href="/assinatura?tab=faturas"
          className="flex items-center gap-1 text-xs px-3 py-2.5 rounded-xl font-medium transition-all hover:bg-white/5"
          style={{ color: textMuted, border: `1px solid ${borderSub}` }}
        >
          Ver faturas <ArrowRight size={11} />
        </Link>
      </div>
    </GlassCard>
  )
}
