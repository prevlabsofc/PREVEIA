'use client'

import { useEffect, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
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
import {
  agruparPeticoesPorStatus,
} from '@/components/dashboard/PeticoesStatusDonut'
import { PageContainer } from '@/components/layout/PageContainer'
import { LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts'
import { useOfficeScope } from '@/components/office/OfficeProvider'
import { ALL_OFFICES_ID } from '@/lib/office-scope'
import { carregarMembrosEscritorio } from '@/lib/equipe'
import { saudacaoAdvogado } from '@/lib/nome-exibicao'
import { CardPlanoAtual } from '@/components/dashboard/CardPlanoAtual'
import { CardNotificacoes } from '@/components/dashboard/CardNotificacoes'
import { usePeticaoGate } from '@/components/peticao/PeticaoGateProvider'
import {
  metricasVazias,
  type DashboardMetricas,
} from '@/lib/dashboard-metricas'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

interface Lawyer {
  id?: string
  name: string
  plan: string
  docs_limit: number
  docs_trial_used: number
  office_id?: string | null
  [key: string]: unknown
}
interface Doc {
  id: string
  title?: string
  type?: string
  agent_type?: string
  client_name?: string
  lawyer_id?: string
  created_at: string
  content?: string | null
  qualidade_pendente?: boolean | null
}
interface Membro {
  id: string
  name: string
}

export default function Dashboard() {
  const router = useRouter()
  const { runWithPeticaoGate } = usePeticaoGate()
  const { officeIds, isAllMode, accessible, loadMemberIdsOfScope, selectedOfficeId } = useOfficeScope()
  const [lawyer, setLawyer] = useState<Lawyer | null>(null)
  const [teamDocs, setTeamDocs] = useState<(Doc & { office_id?: string | null })[]>([])
  const [teamClients, setTeamClients] = useState<{ id: string; lawyer_id: string; office_id?: string | null }[]>([])
  const [membros, setMembros] = useState<Membro[]>([])
  const [membroFiltro, setMembroFiltro] = useState<string>('todos')
  /** Página aparece sem esperar um único fetch; cards têm loading próprio. */
  const [ready, setReady] = useState(false)
  const [loadingCards, setLoadingCards] = useState(true)
  const [loadingMetricas, setLoadingMetricas] = useState(true)
  const [periodo, setPeriodo] = useState<'semana' | 'mes' | 'ano'>('semana')
  const [periodoMobile, setPeriodoMobile] = useState<'7d' | '14d' | '30d'>('7d')
  const [openSupport, setOpenSupport] = useState(false)
  const [isLight, setIsLight] = useState(false)
  const [authFullName, setAuthFullName] = useState<string | null>(null)
  const [metricas, setMetricas] = useState<DashboardMetricas>(metricasVazias())
  const animSaudacao = useSaudacaoSessionAnim()

  function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
    return new Promise((resolve) => {
      let done = false
      const t = window.setTimeout(() => {
        if (done) return
        done = true
        resolve(fallback)
      }, ms)
      void promise.then(
        (v) => {
          if (done) return
          done = true
          window.clearTimeout(t)
          resolve(v)
        },
        () => {
          if (done) return
          done = true
          window.clearTimeout(t)
          resolve(fallback)
        },
      )
    })
  }

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (openSupport) {
      const t = setTimeout(() => setOpenSupport(false), 500)
      return () => clearTimeout(t)
    }
  }, [openSupport])

  useEffect(() => {
    let cancelled = false

    async function loadLawyer(userId: string, fullName: string | null, email: string) {
      const { data: l, error: lawyerErr } = await supabase
        .from('lawyers')
        .select(
          'id, name, email, plan, docs_limit, docs_trial_used, office_id, office_name, sexo, genero, tratamento, trial_expires_at',
        )
        .eq('id', userId)
        .maybeSingle()
      if (lawyerErr) console.warn('[dashboard] lawyers:', lawyerErr.message)

      let officeNome: string | null = null
      const officeId = (l as Lawyer | null)?.office_id
      if (officeId) {
        const { data: of } = await supabase
          .from('offices')
          .select('id, nome')
          .eq('id', officeId)
          .maybeSingle()
        officeNome = typeof of?.nome === 'string' ? of.nome : null
      }
      const lawyerRow = l as Lawyer | null
      const nameFromDb =
        typeof lawyerRow?.name === 'string' ? lawyerRow.name.trim() : ''
      if (cancelled) return
      setLawyer(
        lawyerRow
          ? {
              ...lawyerRow,
              name: nameFromDb || fullName || '',
              office_name: officeNome ||
                (typeof lawyerRow.office_name === 'string' ? lawyerRow.office_name : null),
            }
          : {
              name: fullName || '',
              plan: '',
              docs_limit: 0,
              docs_trial_used: 0,
              email,
            },
      )
    }

    async function loadLists(userId: string) {
      const memberIds = await loadMemberIdsOfScope()
      const ids = memberIds.length ? memberIds : [userId]
      const time = await carregarMembrosEscritorio(supabase, userId, officeIds)
      if (!cancelled) {
        setMembros(time.map((m) => ({ id: m.id, name: m.name || '—' })))
      }

      const DOC_COLS =
        'id, title, type, agent_type, client_name, lawyer_id, office_id, created_at, qualidade_pendente'
      let docsQuery = supabase
        .from('documents')
        .select(DOC_COLS)
        .order('created_at', { ascending: false })
        .limit(200)
      let clientsQuery = supabase.from('clients').select('id, lawyer_id, office_id').limit(500)
      if (officeIds.length === 1) {
        docsQuery = docsQuery.eq('office_id', officeIds[0])
        clientsQuery = clientsQuery.eq('office_id', officeIds[0])
      } else if (officeIds.length > 1) {
        docsQuery = docsQuery.in('office_id', officeIds)
        clientsQuery = clientsQuery.in('office_id', officeIds)
      } else {
        docsQuery = docsQuery.in('lawyer_id', ids)
        clientsQuery = clientsQuery.in('lawyer_id', ids)
      }

      const [{ data: d, error: docsErr }, { data: c, error: clientsErr }] = await Promise.all([
        docsQuery,
        clientsQuery,
      ])

      let docsData = d
      if (docsErr) {
        console.error('[dashboard] documents:', docsErr.message)
        if (ids.length > 0) {
          const { data: fallback } = await supabase
            .from('documents')
            .select(DOC_COLS)
            .in('lawyer_id', ids)
            .order('created_at', { ascending: false })
            .limit(200)
          docsData = fallback
        }
      }

      let clientsData = c
      if (clientsErr) {
        console.error('[dashboard] clients:', clientsErr.message)
        if (ids.length > 0) {
          const { data: fallbackC } = await supabase
            .from('clients')
            .select('id, lawyer_id, office_id')
            .in('lawyer_id', ids)
            .limit(500)
          clientsData = fallbackC
        }
      }

      if (cancelled) return
      setTeamDocs((docsData as Doc[]) || [])
      setTeamClients((clientsData as { id: string; lawyer_id: string; office_id?: string | null }[]) || [])
    }

    async function loadMetricas() {
      try {
        const officeQ =
          isAllMode || !selectedOfficeId ? ALL_OFFICES_ID : selectedOfficeId
        const res = await fetch(
          `/api/dashboard/metricas?office_id=${encodeURIComponent(officeQ)}`,
        )
        if (!res.ok || cancelled) return
        const json = await res.json()
        if (!cancelled && json.metricas) setMetricas(json.metricas as DashboardMetricas)
      } catch (err) {
        console.warn('[dashboard] metricas:', err)
      }
    }

    async function boot() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) {
        if (!cancelled) setReady(true)
        return
      }
      const meta = user.user_metadata || {}
      const fullName =
        (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
        (typeof meta.name === 'string' && meta.name.trim()) ||
        null
      setAuthFullName(fullName)
      setReady(true)

      setLoadingCards(true)
      setLoadingMetricas(true)

      await Promise.all([
        withTimeout(loadLawyer(user.id, fullName, user.email || ''), 8000, undefined),
        withTimeout(
          loadLists(user.id).finally(() => {
            if (!cancelled) setLoadingCards(false)
          }),
          8000,
          undefined,
        ).finally(() => {
          if (!cancelled) setLoadingCards(false)
        }),
        withTimeout(
          loadMetricas().finally(() => {
            if (!cancelled) setLoadingMetricas(false)
          }),
          8000,
          undefined,
        ).finally(() => {
          if (!cancelled) setLoadingMetricas(false)
        }),
      ])
    }

    void boot()
    return () => {
      cancelled = true
    }
  }, [officeIds.join(','), loadMemberIdsOfScope, isAllMode, selectedOfficeId])

  const allDocs = membroFiltro === 'todos'
    ? teamDocs
    : teamDocs.filter(d => d.lawyer_id === membroFiltro)

  const clientCount = membroFiltro === 'todos'
    ? teamClients.length
    : teamClients.filter(c => c.lawyer_id === membroFiltro).length

  const docs = allDocs.slice(0, 5)

  const hoje = new Date()
  const diasSemana = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']
  const meses = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']

  const chartData = periodo === 'semana'
    ? Array.from({ length: 7 }).map((_, i) => {
        const d = new Date(hoje)
        d.setDate(hoje.getDate() - (6 - i))
        return {
          dia: diasSemana[d.getDay()],
          docs: allDocs.filter(doc => new Date(doc.created_at).toDateString() === d.toDateString()).length
        }
      })
    : periodo === 'mes'
    ? Array.from({ length: 30 }).map((_, i) => {
        const d = new Date(hoje)
        d.setDate(hoje.getDate() - (29 - i))
        return {
          dia: `${d.getDate()}/${d.getMonth()+1}`,
          docs: allDocs.filter(doc => new Date(doc.created_at).toDateString() === d.toDateString()).length
        }
      })
    : Array.from({ length: 12 }).map((_, i) => {
        return {
          dia: meses[i],
          docs: allDocs.filter(doc => {
            const d = new Date(doc.created_at)
            return d.getFullYear() === hoje.getFullYear() && d.getMonth() === i
          }).length
        }
      })

  const diasMobile = periodoMobile === '7d' ? 7 : periodoMobile === '14d' ? 14 : 30
  const chartDataMobile = Array.from({ length: diasMobile }).map((_, i) => {
    const d = new Date(hoje)
    d.setDate(hoje.getDate() - (diasMobile - 1 - i))
    return {
      dia: periodoMobile === '7d' ? diasSemana[d.getDay()] : `${d.getDate()}/${d.getMonth() + 1}`,
      docs: allDocs.filter((doc) => new Date(doc.created_at).toDateString() === d.toDateString()).length,
    }
  })
  const totalMobile = chartDataMobile.reduce((s, x) => s + x.docs, 0)
  const melhorMobile = chartDataMobile.reduce(
    (best, x) => (x.docs > best.docs ? x : best),
    chartDataMobile[0] || { dia: '—', docs: 0 },
  )
  const chartResumoMobile = {
    total: totalMobile,
    media: diasMobile > 0 ? Math.round((totalMobile / diasMobile) * 10) / 10 : 0,
    melhor: melhorMobile.docs > 0 ? melhorMobile.dia : '—',
  }
  const statusSlices = agruparPeticoesPorStatus(allDocs)

  if (!ready) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center">
        <div
          className="w-8 h-8 rounded-full border-2 animate-spin"
          style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
        />
      </div>
    )
  }

  const saudacao = saudacaoAdvogado({
    // Prioridade: lawyers.name → user_metadata.full_name → e-mail
    name: typeof lawyer?.name === 'string' ? lawyer.name.trim() || null : null,
    email: typeof lawyer?.email === 'string' ? lawyer.email : null,
    office_name:
      typeof lawyer?.office_name === 'string' ? lawyer.office_name : null,
    sexo:
      typeof lawyer?.sexo === 'string'
        ? lawyer.sexo
        : typeof lawyer?.genero === 'string'
          ? lawyer.genero
          : null,
    tratamento:
      typeof lawyer?.tratamento === 'string' ? lawyer.tratamento : null,
    full_name: authFullName,
  })

  const totalDocs = allDocs.length
  const ultimasPeticoes = allDocs.slice(0, 3)

  const resumoDiaParts: string[] = []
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

  const dash = (n: number) => (loadingMetricas ? '—' : n)
  const indicatorCards = [
    {
      icon: FileText,
      label: 'Petições geradas',
      value: dash(metricas.peticoes.total),
      detail: loadingMetricas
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
      detail: loadingMetricas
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
      detail: loadingMetricas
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
      detail: loadingMetricas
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
      value: loadingMetricas ? '—' : metricas.tempoEconomizadoHoras,
      suffix: loadingMetricas ? '' : 'h',
      detail: loadingMetricas ? ' ' : 'Estimativa (2h / petição)',
      detailColor: mutedDetail,
      href: '/documentos',
      tooltip: 'estimativa',
    },
  ] as const

  void clientCount
  void loadingCards

  return (
    <PageContainer hideBack contentClassName="overflow-x-hidden max-w-full">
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

      {/* Desktop (>=768px) — sem banners de cadastro/termos */}
      <div className="hidden md:block">
      {/* SAUDAÇÃO */}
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
        ) : null}
      </div>

      {/* NOVA PETIÇÃO + AÇÕES RÁPIDAS */}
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
                border: isLight ? '1px solid rgba(212,175,55,0.28)' : '1px solid rgba(212,175,55,0.22)',
              }}
            >
              <Brain size={22} color="#D4AF37" strokeWidth={1.75} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-bold text-lg" style={{ color: heroText }}>
                {totalDocs === 0 ? 'Gere sua primeira petição' : 'Nova petição'}
              </h3>
              <p className="text-xs mt-1" style={{ color: heroMuted }}>
                Assistente para geração e orientação de peças com IA.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              void runWithPeticaoGate(() => {
                router.push('/agentes')
              })
            }}
            className="mt-5 inline-flex items-center justify-center gap-2 w-full text-sm px-5 py-3 rounded-xl font-bold transition-opacity hover:opacity-90"
            style={{
              background: 'var(--form-btn-primary-bg, #D9A21B)',
              color: 'var(--form-btn-primary-text, #18213A)',
            }}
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
                  border: isLight ? '1px solid rgba(0,0,0,0.08)' : '1px solid rgba(255,255,255,0.08)',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.color = '#D4AF37'
                  e.currentTarget.style.borderColor = 'rgba(212,175,55,0.45)'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.color = isLight ? '#3F3F46' : '#E4E4E7'
                  e.currentTarget.style.borderColor = isLight
                    ? 'rgba(0,0,0,0.08)'
                    : 'rgba(255,255,255,0.08)'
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
                  const beneficio = d.title || d.agent_type || d.type || 'Petição'
                  const cliente = d.client_name || 'Cliente'
                  const data = new Date(d.created_at).toLocaleDateString('pt-BR')
                  return (
                    <Link
                      key={d.id}
                      href="/documentos"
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
                      <span className="flex-shrink-0 tabular-nums" style={{ color: heroMuted }}>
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
          className="lg:col-span-4 rounded-2xl p-4 sm:p-5 flex flex-col h-full min-h-0"
          style={{
            background: cardBg,
            border: `1px solid ${cardBorder}`,
            boxShadow: cardShadow,
          }}
        >
          <h3 className="font-bold mb-1 text-sm flex-shrink-0" style={{ color: heroText }}>
            Ações Rápidas
          </h3>
          <div className="flex flex-col flex-1 justify-start">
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
                    className="text-xs font-medium flex-1 text-left min-w-0 truncate"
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
                <Link key={item.label} href={item.href} className={className} style={wrapStyle}>
                  {inner}
                </Link>
              )
            })}
          </div>
        </div>
      </div>

      {/* LINHA DE INDICADORES */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4 mb-6">
        {indicatorCards.map((s, i) => {
          const sozinhoNaLinha =
            indicatorCards.length % 2 === 1 && i === indicatorCards.length - 1
          return (
            <div
              key={s.label}
              className={sozinhoNaLinha ? 'col-span-2 md:col-span-1 xl:col-span-1' : ''}
            >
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
            </div>
          )
        })}
      </div>

      {/* PRODUTIVIDADE */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-4"
      >
        <GlassCard intensity={0.3} style={{ padding: 24, height: '100%' }}>
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-white">Gráfico de Produtividade Semanal</h3>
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
                    border: periodo === p ? '1px solid rgba(212,175,55,0.3)' : '1px solid transparent',
                  }}
                >
                  {p === 'semana' ? 'Semana' : p === 'mes' ? 'Mês' : 'Ano'}
                </button>
              ))}
            </div>
          </div>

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
                stroke="#D4AF37"
                strokeWidth={3}
                dot={{ fill: '#D4AF37', r: 4 }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </GlassCard>
      </motion.div>

      {/* PLANO + NOTIFICAÇÕES */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4 items-stretch">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col"
        >
          <CardPlanoAtual
            lawyer={lawyer}
            docs={teamDocs}
            membros={membros}
            isLight={isLight}
          />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="flex flex-col"
        >
          <CardNotificacoes isLight={isLight} />
        </motion.div>
      </div>

      {/* DOCUMENTOS RECENTES */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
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
          {docs.length === 0 ? (
            <div className="space-y-2">
              {[
                {
                  t: 'Petição Inicial - Salário Maternidade Rural',
                  c: 'Maria do Socorro Silva Costa',
                  d: '25/02/2026',
                },
                {
                  t: 'Requerimento - Aposentadoria por Idade',
                  c: 'João Pereira da Silva',
                  d: '24/02/2026',
                },
                {
                  t: 'Apelação - Benefício por Incapacidade',
                  c: 'Antônia Clara dos Santos',
                  d: '23/02/2026',
                },
              ].map((doc, i) => (
                <div
                  key={i}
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
                    <div className="text-sm font-medium text-white truncate">{doc.t}</div>
                    <div className="text-[11px] text-gray-500">{doc.c}</div>
                  </div>
                  <span className="text-[11px] text-gray-500">{doc.d}</span>
                  <MoreVertical size={14} color="#555" />
                </div>
              ))}
            </div>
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
                      {d.title || d.type || 'Petição'}
                    </div>
                    <div className="text-[11px] text-gray-500">
                      {d.client_name || 'Cliente'}
                      {isAllMode && (d as Doc & { office_id?: string }).office_id
                        ? ` · ${accessible.find((o) => o.id === (d as Doc & { office_id?: string }).office_id)?.nome || 'Escritório'}`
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

      {/* RODAPÉ */}
      <div
        className="text-center mt-6 flex items-center justify-center gap-2 text-[11px]"
        style={{ color: '#555' }}
      >
        <span className="text-gradient-gold font-bold">MARPLE</span> · Inteligência Jurídica
        que transforma resultados. · 🔒 Segurança de nível bancário
      </div>
      </div>

      <SupportChat defaultOpen={openSupport} />
    </PageContainer>
  )
}
