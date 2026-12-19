'use client'

import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  FileText,
  Users,
  Clock,
  Plus,
  ArrowRight,
  Brain,
  MoreVertical,
  Headphones,
  BookOpen as BookOpenIcon,
  ListTodo,
  CalendarClock,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { GlassCard } from '@/components/GlassCard'
import { SupportChat } from '@/components/SupportChat'
import { StatCard } from '@/components/dashboard/StatCard'
import { DashboardMobile } from '@/components/dashboard/DashboardMobile'
import {
  CascataAposSaudacao,
  SaudacaoAnimada,
  useSaudacaoSessionAnim,
} from '@/components/dashboard/SaudacaoAnimada'
import { PageContainer } from '@/components/layout/PageContainer'
import { LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts'
import { useOffice } from '@/components/providers/OfficeProvider'
import { useAuth } from '@/components/providers/AuthProvider'
import { useProfile } from '@/components/providers/ProfileProvider'
import { ALL_OFFICES_ID } from '@/lib/office-scope'
import { saudacaoAdvogado } from '@/lib/nome-exibicao'
import { BannerCadastroIncompleto } from '@/components/dashboard/BannerCadastroIncompleto'
import { useCadastroIncompleto } from '@/components/cadastro/CadastroIncompletoProvider'
import { cadastroNoticeDismissed, dismissCadastroNotice } from '@/lib/system-notices'
import { CardPlanoAtual } from '@/components/dashboard/CardPlanoAtual'
import { CardNotificacoes } from '@/components/dashboard/CardNotificacoes'
import { usePeticaoGate } from '@/components/peticao/PeticaoGateProvider'
import { createClientComponentClient } from '@/lib/supabase/client'
import {
  normalizarResumo,
  resumoDeMetricasApi,
  resumoParaMetricas,
  resumoVazio,
  statusSlicesDoResumo,
  type DashboardPonto,
  type DashboardResumoPayload,
} from '@/lib/dashboard-resumo'
import type { DashboardMetricas } from '@/lib/dashboard-metricas'

const supabase = createClientComponentClient()

type PeriodoChart = 'semana' | 'mes' | 'ano'

function officeIdParaRpc(
  isAllMode: boolean,
  selectedOfficeId: string | null,
): string | null {
  if (isAllMode || !selectedOfficeId || selectedOfficeId === ALL_OFFICES_ID) {
    return null
  }
  return selectedOfficeId
}

function SkeletonBlock({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-xl ${className}`}
      style={{ background: 'rgba(212,175,55,0.08)' }}
    />
  )
}

export default function Dashboard() {
  const router = useRouter()
  const { runWithPeticaoGate } = usePeticaoGate()
  const { selectedOfficeId, members, accessible } = useOffice()
  const { user } = useAuth()
  const { profile, lawyer } = useProfile()
  const lawyerRow = profile ?? lawyer
  const { progresso: progressoCadastro } = useCadastroIncompleto()
  const [bannerDispensado, setBannerDispensado] = useState(false)
  const [periodo, setPeriodo] = useState<PeriodoChart>('semana')
  const [periodoMobile, setPeriodoMobile] = useState<'7d' | '14d' | '30d'>('7d')
  const [openSupport, setOpenSupport] = useState(false)
  const [isLight, setIsLight] = useState(false)
  const animSaudacao = useSaudacaoSessionAnim()

  const isAllMode =
    !selectedOfficeId || selectedOfficeId === ALL_OFFICES_ID
  const officeRpc = officeIdParaRpc(isAllMode, selectedOfficeId)

  const resumoQuery = useQuery({
    queryKey: ['dashboard_resumo', officeRpc, user?.id],
    enabled: Boolean(user?.id),
    staleTime: 60_000,
    retry: false,
    queryFn: async (): Promise<DashboardResumoPayload> => {
      // Sempre passar p_office_id (mesmo null) — evita ambiguidade PostgREST
      // entre dashboard_resumo() e dashboard_resumo(uuid).
      const { data, error } = await supabase.rpc('dashboard_resumo', {
        p_office_id: officeRpc,
      })
      if (!error) return normalizarResumo(data)

      // Fallback: API REST se a RPC não existir / overload / erro de permissão.
      const qs = officeRpc ? `?office_id=${encodeURIComponent(officeRpc)}` : ''
      const res = await fetch(`/api/dashboard/metricas${qs}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      })
      if (!res.ok) throw error
      const json = (await res.json()) as { metricas?: DashboardMetricas }
      if (!json.metricas) throw error
      return resumoDeMetricasApi(json.metricas)
    },
  })

  const produtividadeQuery = useQuery({
    queryKey: ['dashboard_produtividade', periodo, officeRpc, user?.id],
    enabled: Boolean(user?.id) && periodo !== 'semana',
    staleTime: 60_000,
    retry: false,
    queryFn: async (): Promise<DashboardPonto[]> => {
      const { data, error } = await supabase.rpc('dashboard_produtividade', {
        p_periodo: periodo,
        p_office_id: officeRpc,
      })
      if (error) return []
      const raw = data as { pontos?: DashboardPonto[] } | null
      return Array.isArray(raw?.pontos) ? raw.pontos : []
    },
  })

  /** Mobile 14d/30d: reutiliza série diária de 30 dias (RPC `mes`). */
  const produtividadeMobileQuery = useQuery({
    queryKey: ['dashboard_produtividade', 'mes', 'mobile', officeRpc, user?.id],
    enabled: Boolean(user?.id) && periodoMobile !== '7d',
    staleTime: 60_000,
    retry: false,
    queryFn: async (): Promise<DashboardPonto[]> => {
      const { data, error } = await supabase.rpc('dashboard_produtividade', {
        p_periodo: 'mes',
        p_office_id: officeRpc,
      })
      if (error) return []
      const raw = data as { pontos?: DashboardPonto[] } | null
      return Array.isArray(raw?.pontos) ? raw.pontos : []
    },
  })

  useEffect(() => {
    if (!lawyerRow?.id) return
    setBannerDispensado(cadastroNoticeDismissed(lawyerRow.id))
  }, [lawyerRow?.id])

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!openSupport) return
    const t = setTimeout(() => setOpenSupport(false), 500)
    return () => clearTimeout(t)
  }, [openSupport])

  const resumo = resumoQuery.data ?? resumoVazio()
  const metricas = resumoParaMetricas(resumo)
  // Skeleton só no 1º load — refetch em cache não pisca os cards
  const loadingCards = resumoQuery.isLoading && !resumoQuery.data
  /** Erro só no bloco de indicadores — nunca faixa no topo da página. */
  const cardsError = resumoQuery.isError && !resumoQuery.data
  const docs = resumo.ultimos_documentos
  const statusSlices = statusSlicesDoResumo(resumo)

  const chartDataSemana = useMemo(() => {
    if (resumo.produtividade_semana.length) return resumo.produtividade_semana
    return Array.from({ length: 7 }).map((_, i) => {
      const labels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
      const d = new Date()
      d.setDate(d.getDate() - (6 - i))
      return { dia: labels[d.getDay()], docs: 0 }
    })
  }, [resumo.produtividade_semana])

  const chartData =
    periodo === 'semana'
      ? chartDataSemana
      : produtividadeQuery.data?.length
        ? produtividadeQuery.data
        : chartDataSemana

  const chartVazio = chartData.every((p) => !(p.docs > 0))

  const diasMobile = periodoMobile === '7d' ? 7 : periodoMobile === '14d' ? 14 : 30
  const chartDataMobile = useMemo(() => {
    if (periodoMobile === '7d') return chartDataSemana
    const serie = produtividadeMobileQuery.data?.length
      ? produtividadeMobileQuery.data
      : chartDataSemana
    return serie.slice(-diasMobile)
  }, [periodoMobile, chartDataSemana, produtividadeMobileQuery.data, diasMobile])
  const totalMobile = chartDataMobile.reduce((s, x) => s + (x.docs || 0), 0)
  const melhorMobile = chartDataMobile.reduce(
    (best, x) => ((x.docs || 0) > (best.docs || 0) ? x : best),
    chartDataMobile[0] || { dia: '—', docs: 0 },
  )
  const chartResumoMobile = {
    total: totalMobile,
    media: chartDataMobile.length
      ? Math.round((totalMobile / chartDataMobile.length) * 10) / 10
      : 0,
    melhor: (melhorMobile.docs || 0) > 0 ? melhorMobile.dia : '—',
  }

  const authFullName =
    (typeof user?.user_metadata?.full_name === 'string' &&
      user.user_metadata.full_name.trim()) ||
    (typeof user?.user_metadata?.name === 'string' && user.user_metadata.name.trim()) ||
    null

  const saudacao = saudacaoAdvogado({
    name:
      typeof lawyerRow?.name === 'string' ? lawyerRow.name.trim() || null : null,
    email:
      typeof lawyerRow?.email === 'string' ? lawyerRow.email : user?.email || null,
    office_name:
      typeof lawyerRow?.office_name === 'string' ? lawyerRow.office_name : null,
    full_name: authFullName,
  })

  const totalDocs = resumo.peticoes_total
  const ultimasPeticoes = docs.slice(0, 3)
  const membros = (members || []).map((m) => ({
    id: m.id,
    name: m.name || '—',
  }))

  const resumoDiaParts: string[] = []
  if (!loadingCards) {
    if (metricas.prazos.estaSemana > 0) {
      resumoDiaParts.push(
        `${metricas.prazos.estaSemana} prazo${metricas.prazos.estaSemana === 1 ? '' : 's'} esta semana`,
      )
    }
    if (metricas.tarefas.abertas > 0) {
      resumoDiaParts.push(
        `${metricas.tarefas.abertas} tarefa${metricas.tarefas.abertas === 1 ? '' : 's'} aberta${metricas.tarefas.abertas === 1 ? '' : 's'}`,
      )
    }
  }
  const resumoDia = resumoDiaParts.join(' · ')

  const beneficiosRapidos = [
    { key: 'salario-maternidade-rural', label: 'Salário-Maternidade' },
    { key: 'apos-idade-rural-mulher', label: 'Aposent. Rural' },
    { key: 'bpc-idoso', label: 'BPC/LOAS' },
    { key: 'auxilio-incapacidade', label: 'Auxílio-doença' },
  ] as const

  const acoesRapidas = [
    { href: '/agentes', icon: Plus, label: 'Novo Documento Rápido' },
    { href: '/agentes', icon: FileText, label: 'Petição Inicial' },
    { href: '/jurisprudencia', icon: BookOpenIcon, label: 'Consultar Jurisprudência' },
    { href: '/analise-previdenciaria', icon: Brain, label: 'Análise Previdenciária' },
  ] as const

  const heroText = isLight ? '#1E1E1E' : '#fff'
  const heroMuted = isLight ? '#6B6457' : '#9ca3af'
  const cardBg = isLight ? '#FFFFFF' : '#16181D'
  const cardBorder = isLight ? '#EADFC4' : 'rgba(255,255,255,0.07)'
  const cardShadow = isLight
    ? '0 1px 2px rgba(24, 33, 58, 0.04)'
    : '0 1px 3px rgba(0, 0, 0, 0.22)'
  const iconNeutral = isLight ? '#8A8478' : '#A1A1AA'
  const iconNeutralBg = isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)'
  const divider = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)'
  const mutedDetail = isLight ? '#6B6457' : '#9CA3AF'

  const dash = (n: number) => (loadingCards ? '—' : n)
  const indicatorCards = [
    {
      icon: FileText,
      label: 'Petições geradas',
      value: dash(metricas.peticoes.total),
      detail: loadingCards
        ? ' '
        : metricas.peticoes.esteMes > 0
          ? `+${metricas.peticoes.esteMes} este mês`
          : metricas.peticoes.total === 0
            ? 'Comece agora'
            : 'Nenhuma este mês',
      detailColor: metricas.peticoes.esteMes > 0 ? '#22C55E' : mutedDetail,
      href: '/documentos',
    },
    {
      icon: Users,
      label: 'Clientes ativos',
      value: dash(metricas.clientes.total),
      detail: loadingCards
        ? ' '
        : metricas.clientes.esteMes > 0
          ? `+${metricas.clientes.esteMes} este mês`
          : metricas.clientes.total === 0
            ? 'Nenhum ainda'
            : 'Nenhum este mês',
      detailColor: metricas.clientes.esteMes > 0 ? '#22C55E' : mutedDetail,
      href: '/clientes',
    },
    {
      icon: ListTodo,
      label: 'Tarefas abertas',
      value: dash(metricas.tarefas.abertas),
      detail: loadingCards
        ? ' '
        : metricas.tarefas.atrasadas > 0
          ? `${metricas.tarefas.atrasadas} atrasadas`
          : metricas.tarefas.abertas === 0
            ? 'Nenhuma aberta'
            : 'Nenhuma atrasada',
      detailColor: metricas.tarefas.atrasadas > 0 ? '#EF4444' : mutedDetail,
      href: '/tarefas',
    },
    {
      icon: CalendarClock,
      label: 'Prazos esta semana',
      value: dash(metricas.prazos.estaSemana),
      detail: loadingCards
        ? ' '
        : metricas.prazos.proximo
          ? `próximo: ${metricas.prazos.proximo}`
          : 'Nenhum esta semana',
      detailColor: mutedDetail,
      href: '/prazos',
    },
    {
      icon: Clock,
      label: 'Tempo economizado',
      value: loadingCards ? '—' : metricas.tempoEconomizadoHoras,
      suffix: loadingCards ? '' : 'h',
      detail: loadingCards ? ' ' : 'Estimativa (2h / petição)',
      detailColor: mutedDetail,
      href: '/documentos',
      tooltip: 'estimativa',
    },
  ] as const

  const tituloPeticao =
    totalDocs === 0 ? 'Gere sua primeira petição' : 'Gerar nova petição'
  const subtituloPeticao =
    totalDocs === 0
      ? 'Assistente para geração e orientação de peças com IA.'
      : `Você já gerou ${totalDocs} ${totalDocs === 1 ? 'petição' : 'petições'}`

  const mostrarBannerPerfil = Boolean(
    progressoCadastro && !progressoCadastro.completo && !bannerDispensado && lawyerRow?.id,
  )

  return (
    <PageContainer hideBack contentClassName="overflow-x-hidden max-w-full">
      {mostrarBannerPerfil && progressoCadastro ? (
        <BannerCadastroIncompleto
          progresso={progressoCadastro}
          isLight={isLight}
          onDismiss={() => {
            if (!lawyerRow?.id) return
            dismissCadastroNotice(lawyerRow.id)
            setBannerDispensado(true)
          }}
        />
      ) : null}
      <DashboardMobile
        isLight={isLight}
        saudacao={saudacao}
        animateSaudacao={animSaudacao}
        metricas={metricas}
        statusSlices={statusSlices}
        chartData={chartDataMobile}
        periodo={periodoMobile}
        onPeriodo={setPeriodoMobile}
        chartResumo={chartResumoMobile}
        beneficiosRapidos={beneficiosRapidos}
        ultimasPeticoes={ultimasPeticoes}
      />

      <div className="hidden md:block">
        <div className="mb-6">
          <SaudacaoAnimada
            texto={saudacao}
            animate={animSaudacao}
            className="font-bold tracking-tight leading-tight"
            style={{ color: heroText, fontSize: 28 }}
          />
          {resumoDia ? (
            <CascataAposSaudacao animate={animSaudacao} index={0}>
              <p className="text-sm mt-1.5" style={{ color: heroMuted }}>
                {resumoDia}
              </p>
            </CascataAposSaudacao>
          ) : loadingCards ? (
            <SkeletonBlock className="h-4 w-48 mt-2" />
          ) : null}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch mb-6 min-w-0">
          <div
            className="lg:col-span-8 rounded-2xl p-5 sm:p-6 flex flex-col h-full min-h-0 min-w-0 overflow-hidden"
            style={{
              background: cardBg,
              border: `1px solid ${cardBorder}`,
              boxShadow: cardShadow,
            }}
          >
            <div className="flex items-start gap-3">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{
                  background: isLight ? 'rgba(212,175,55,0.12)' : 'rgba(212,175,55,0.14)',
                  border: isLight
                    ? '1px solid rgba(212,175,55,0.28)'
                    : '1px solid rgba(212,175,55,0.22)',
                }}
              >
                <Brain size={22} color="#D4AF37" strokeWidth={1.75} />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-lg" style={{ color: heroText }}>
                  {loadingCards ? (
                    <SkeletonBlock className="h-6 w-56" />
                  ) : (
                    tituloPeticao
                  )}
                </h3>
                <p className="text-xs mt-1" style={{ color: heroMuted }}>
                  {loadingCards ? (
                    <SkeletonBlock className="h-3 w-72 mt-1" />
                  ) : (
                    subtituloPeticao
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                void runWithPeticaoGate(() => {
                  router.push('/gerar-peca?tab=fluxos')
                })
              }}
              className="btn-gold mt-5 inline-flex items-center justify-center gap-2 w-full text-sm px-5 py-3 rounded-xl font-bold"
            >
              Gerar petição <ArrowRight size={16} />
            </button>

            <div className="mt-4 min-w-0">
              <span
                className="text-[10px] font-bold tracking-widest block mb-2"
                style={{ color: heroMuted }}
              >
                ATALHOS
              </span>
              <div className="flex flex-wrap gap-2 items-center -mx-1 px-1 sm:mx-0 sm:px-0 overflow-x-auto sm:overflow-visible scroll-smooth pb-0.5">
                {beneficiosRapidos.map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      void runWithPeticaoGate(() => {
                        router.push(`/agentes?agent=${key}`)
                      })
                    }}
                    className="text-[11px] font-medium px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    style={{
                      color: isLight ? '#3F3F46' : '#E4E4E7',
                      background: isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)',
                      border: isLight
                        ? '1px solid rgba(0,0,0,0.08)'
                        : '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {ultimasPeticoes.length > 0 && (
              <div className="mt-auto pt-5">
                <div
                  className="text-[10px] font-bold tracking-widest mb-2"
                  style={{ color: heroMuted }}
                >
                  ÚLTIMAS PETIÇÕES
                </div>
                <div className="space-y-0" style={{ borderTop: `1px solid ${divider}` }}>
                  {ultimasPeticoes.map((d) => {
                    const beneficio = d.title || d.agent_type || 'Petição'
                    const cliente = d.client_name || 'Cliente'
                    const data = new Date(d.created_at).toLocaleDateString('pt-BR')
                    return (
                      <Link
                        key={d.id}
                        href={`/documentos/${d.id}`}
                        className="flex items-center gap-2 py-2.5 text-xs transition-opacity hover:opacity-80"
                        style={{
                          borderBottom: `1px solid ${divider}`,
                          color: heroText,
                        }}
                      >
                        <span className="truncate font-medium min-w-0 flex-1">
                          {cliente}
                          <span style={{ color: heroMuted }}> · {beneficio}</span>
                        </span>
                        <span
                          className="flex-shrink-0 tabular-nums"
                          style={{ color: heroMuted }}
                        >
                          {data}
                        </span>
                      </Link>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          <div
            className="lg:col-span-4 rounded-2xl p-4 sm:p-5 flex flex-col self-start w-full"
            style={{
              background: cardBg,
              border: `1px solid ${cardBorder}`,
              boxShadow: cardShadow,
            }}
          >
            <h3 className="font-bold mb-1 text-sm flex-shrink-0" style={{ color: heroText }}>
              Ações Rápidas
            </h3>
            <div className="flex flex-col">
              {[
                ...acoesRapidas.map((a) => ({ ...a, kind: 'link' as const })),
                {
                  href: '#suporte',
                  icon: Headphones,
                  label: 'Fale com o suporte',
                  kind: 'support' as const,
                },
              ].map((item, idx, arr) => {
                const Icon = item.icon
                const className =
                  'group flex items-center gap-3 h-12 px-1 w-full text-left transition-colors'
                const inner = (
                  <>
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                      style={{
                        background: iconNeutralBg,
                        border: isLight
                          ? '1px solid rgba(0,0,0,0.06)'
                          : '1px solid rgba(255,255,255,0.06)',
                      }}
                    >
                      <Icon size={15} color={iconNeutral} strokeWidth={1.75} />
                    </div>
                    <span
                      className="text-xs font-medium flex-1 text-left min-w-0 leading-snug line-clamp-2"
                      style={{ color: heroText }}
                    >
                      {item.label}
                    </span>
                    <ArrowRight
                      size={13}
                      color={isLight ? '#999' : '#666'}
                      className="flex-shrink-0 group-hover:translate-x-0.5 transition-transform"
                    />
                  </>
                )
                const wrapStyle = {
                  borderBottom:
                    idx < arr.length - 1 ? `1px solid ${divider}` : 'none',
                } as const

                if (item.kind === 'support') {
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => setOpenSupport(true)}
                      className={className}
                      style={wrapStyle}
                    >
                      {inner}
                    </button>
                  )
                }
                if (item.href === '/agentes') {
                  return (
                    <button
                      key={item.label}
                      type="button"
                      className={className}
                      style={wrapStyle}
                      onClick={() => {
                        void runWithPeticaoGate(() => {
                          router.push(item.href)
                        })
                      }}
                    >
                      {inner}
                    </button>
                  )
                }
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={className}
                    style={wrapStyle}
                  >
                    {inner}
                  </Link>
                )
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4 mb-6">
          {cardsError ? (
            <div
              className="col-span-2 md:col-span-3 xl:col-span-5 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
              style={{
                background: cardBg,
                border: `1px solid ${cardBorder}`,
                boxShadow: cardShadow,
              }}
              role="alert"
            >
              <p className="text-sm" style={{ color: mutedDetail }}>
                Não foi possível carregar os indicadores.
              </p>
              <button
                type="button"
                onClick={() => void resumoQuery.refetch()}
                className="text-xs px-3 py-1.5 rounded-lg font-medium flex-shrink-0"
                style={{
                  background: 'rgba(212,175,55,0.14)',
                  border: '1px solid rgba(212,175,55,0.35)',
                  color: '#D4AF37',
                }}
              >
                Tentar de novo
              </button>
            </div>
          ) : (
            indicatorCards.map((s, i) => {
              const sozinhoNaLinha =
                indicatorCards.length % 2 === 1 && i === indicatorCards.length - 1
              return (
                <div
                  key={s.label}
                  className={sozinhoNaLinha ? 'col-span-2 md:col-span-1 xl:col-span-1' : ''}
                >
                  {loadingCards ? (
                    <SkeletonBlock className="h-[110px] w-full" />
                  ) : (
                    <StatCard
                      icon={s.icon}
                      label={s.label}
                      value={s.value}
                      suffix={'suffix' in s ? s.suffix : ''}
                      detail={s.detail}
                      detailColor={s.detailColor}
                      href={s.href}
                      tooltip={'tooltip' in s ? s.tooltip : undefined}
                      index={i}
                      isLight={isLight}
                    />
                  )}
                </div>
              )
            })
          )}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.1 }}
          className="mb-4"
        >
          <GlassCard intensity={0.3} style={{ padding: 24, height: '100%' }}>
            <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
              <h3 className="font-bold text-white">
                Produtividade{' '}
                {periodo === 'semana' ? '· Semana' : periodo === 'mes' ? '· Mês' : '· Ano'}
              </h3>
              <div className="flex items-center gap-1" role="tablist" aria-label="Período">
                {(['semana', 'mes', 'ano'] as const).map((p) => (
                  <button
                    key={p}
                    role="tab"
                    aria-selected={periodo === p}
                    onClick={() => setPeriodo(p)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all capitalize"
                    style={{
                      background: periodo === p ? 'rgba(212,175,55,0.15)' : 'transparent',
                      color: periodo === p ? '#D4AF37' : '#666',
                      border:
                        periodo === p
                          ? '1px solid rgba(212,175,55,0.3)'
                          : '1px solid transparent',
                    }}
                  >
                    {p === 'semana' ? 'Semana' : p === 'mes' ? 'Mês' : 'Ano'}
                  </button>
                ))}
              </div>
            </div>

            {loadingCards || (periodo !== 'semana' && produtividadeQuery.isLoading) ? (
              <SkeletonBlock className="h-[200px] w-full" />
            ) : chartVazio ? (
              <div className="flex flex-col items-center justify-center gap-3 py-8 px-4 text-center">
                <p className="text-sm" style={{ color: isLight ? '#5E5E5E' : '#9ca3af' }}>
                  Você ainda não gerou petições
                </p>
                <button
                  type="button"
                  onClick={() => {
                    void runWithPeticaoGate(() => {
                      router.push('/gerar-peca?tab=fluxos')
                    })
                  }}
                  className="btn-gold inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm"
                >
                  Gerar primeira petição
                </button>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={chartData}>
                  <XAxis
                    dataKey="dia"
                    stroke="#555"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#555"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                    tickCount={6}
                  />
                  <Tooltip
                    contentStyle={{
                      background: 'rgba(20,18,10,0.95)',
                      border: '1px solid rgba(212,175,55,0.3)',
                      borderRadius: 12,
                      color: '#fff',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="docs"
                    stroke="var(--action-primary, #D4AF37)"
                    strokeWidth={3}
                    dot={{ fill: 'var(--action-primary, #D4AF37)', r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </GlassCard>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            className="flex flex-col"
          >
            <CardPlanoAtual
              lawyer={lawyer}
              docs={docs}
              membros={membros}
              isLight={isLight}
              peticoesEsteMes={metricas.peticoes.esteMes}
              tempoEconomizadoHoras={metricas.tempoEconomizadoHoras}
            />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            transition={{ delay: 0.1 }}
            className="flex flex-col"
          >
            <CardNotificacoes isLight={isLight} />
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.1 }}
          className="mt-4"
        >
          <GlassCard intensity={0.3} style={{ padding: 24 }}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-white">Documentos Recentes</h3>
              <Link
                href="/documentos"
                className="text-xs flex items-center gap-1"
                style={{ color: '#D4AF37' }}
              >
                Ver todos <ArrowRight size={13} />
              </Link>
            </div>
            {loadingCards ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <SkeletonBlock key={i} className="h-14 w-full" />
                ))}
              </div>
            ) : docs.length === 0 ? (
              <p className="text-sm text-gray-500">Nenhum documento ainda.</p>
            ) : (
              <div className="space-y-2">
                {docs.map((d, i) => (
                  <div
                    key={d.id || i}
                    className="flex items-center gap-3 p-3 rounded-xl transition-all duration-200 hover:bg-white/5"
                    style={{ border: '1px solid rgba(255,255,255,0.05)' }}
                  >
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                      style={{ background: 'rgba(212,175,55,0.12)' }}
                    >
                      <FileText size={15} color="#D4AF37" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-white truncate">
                        {d.title || d.agent_type || 'Petição'}
                      </div>
                      <div className="text-[11px] text-gray-500">
                        {d.client_name || 'Cliente'}
                        {isAllMode && d.office_id
                          ? ` · ${accessible.find((o) => o.id === d.office_id)?.nome || 'Escritório'}`
                          : ''}
                      </div>
                    </div>
                    <span className="text-[11px] text-gray-500">
                      {new Date(d.created_at).toLocaleDateString('pt-BR')}
                    </span>
                    <MoreVertical size={14} color="#555" />
                  </div>
                ))}
              </div>
            )}
          </GlassCard>
        </motion.div>

        <div
          className="text-center mt-6 flex items-center justify-center gap-2 text-[11px]"
          style={{ color: '#555' }}
        >
          {/* TODO-INTEGRACAO: validar com o Fernando. */}
          <span className="text-gradient-gold font-bold">MARPLE</span> · Ferramenta de apoio ao
          advogado. · Acesso controlado por escritório
        </div>
      </div>

      <SupportChat defaultOpen={openSupport} />
    </PageContainer>
  )
}
