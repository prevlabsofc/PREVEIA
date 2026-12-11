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
import { BannerCadastroIncompleto } from '@/components/dashboard/BannerCadastroIncompleto'
import { LegalUpdateNotice } from '@/components/dashboard/LegalUpdateNotice'
import { StatCard } from '@/components/dashboard/StatCard'
import { calcularProgressoCadastro, type ProgressoCadastro } from '@/lib/cadastro-progresso'
import { LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts'
import { useOfficeScope } from '@/components/office/OfficeProvider'
import { ALL_OFFICES_ID } from '@/lib/office-scope'
import { carregarMembrosEscritorio } from '@/lib/equipe'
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
  client_name?: string
  lawyer_id?: string
  created_at: string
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
  const [loading, setLoading] = useState(true)
  const [periodo, setPeriodo] = useState<'semana' | 'mes' | 'ano'>('semana')
  const [openSupport, setOpenSupport] = useState(false)
  const [isLight, setIsLight] = useState(false)
  const [themeMounted, setThemeMounted] = useState(false)
  const [progressoCadastro, setProgressoCadastro] = useState<ProgressoCadastro | null>(null)
  const [metricas, setMetricas] = useState<DashboardMetricas>(metricasVazias())
  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    setThemeMounted(true)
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
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data: l } = await supabase.from('lawyers').select('*').eq('id', user.id).single()
      setLawyer(l as Lawyer)

      let office: Record<string, unknown> | null = null
      const officeId = (l as Lawyer | null)?.office_id
      if (officeId) {
        const { data: of } = await supabase.from('offices').select('*').eq('id', officeId).maybeSingle()
        office = (of as Record<string, unknown>) || null
      }
      const { data: oabs } = await supabase
        .from('lawyer_oabs')
        .select('numero, uf, is_principal, tipo')
        .eq('lawyer_id', user.id)
      setProgressoCadastro(
        calcularProgressoCadastro({
          lawyer: l as Record<string, unknown>,
          office,
          oabs: oabs || [],
        }),
      )

      const memberIds = await loadMemberIdsOfScope()
      const time = await carregarMembrosEscritorio(supabase, user.id, officeIds)
      setMembros(time.map((m) => ({ id: m.id, name: m.name || '—' })))

      let docsQuery = supabase.from('documents').select('*').order('created_at', { ascending: false })
      let clientsQuery = supabase.from('clients').select('id, lawyer_id, office_id')
      if (officeIds.length === 1) {
        docsQuery = docsQuery.eq('office_id', officeIds[0])
        clientsQuery = clientsQuery.eq('office_id', officeIds[0])
      } else if (officeIds.length > 1) {
        docsQuery = docsQuery.in('office_id', officeIds)
        clientsQuery = clientsQuery.in('office_id', officeIds)
      } else {
        docsQuery = docsQuery.in('lawyer_id', memberIds)
        clientsQuery = clientsQuery.in('lawyer_id', memberIds)
      }

      const [{ data: d, error: docsErr }, { data: c, error: clientsErr }] = await Promise.all([
        docsQuery,
        clientsQuery,
      ])

      let docsData = d
      if (docsErr) {
        console.error('[dashboard] documents:', docsErr.message)
        const { data: fallback } = await supabase.from('documents').select('*').in('lawyer_id', memberIds)
        docsData = fallback
      }

      let clientsData = c
      if (clientsErr) {
        console.error('[dashboard] clients:', clientsErr.message)
        const { data: fallbackC } = await supabase.from('clients').select('id, lawyer_id, office_id').in('lawyer_id', memberIds)
        clientsData = fallbackC
      }

      setTeamDocs((docsData as Doc[]) || [])
      setTeamClients((clientsData as { id: string; lawyer_id: string; office_id?: string | null }[]) || [])

      try {
        const officeQ =
          isAllMode || !selectedOfficeId
            ? ALL_OFFICES_ID
            : selectedOfficeId
        const res = await fetch(
          `/api/dashboard/metricas?office_id=${encodeURIComponent(officeQ)}`,
        )
        if (res.ok) {
          const json = await res.json()
          if (json.metricas) setMetricas(json.metricas as DashboardMetricas)
        }
      } catch (err) {
        console.warn('[dashboard] metricas:', err)
      }

      setLoading(false)
    }
    void load()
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

  if (loading)
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div
          className="w-8 h-8 rounded-full border-2 animate-spin"
          style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
        />
      </div>
    )

  const firstName = lawyer?.name?.split(' ')[0] || 'Doutor'

  const totalDocs = allDocs.length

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
  const heroMuted = isLight ? '#666' : '#9ca3af'

  const indicatorCards = [
    {
      icon: FileText,
      label: 'Petições geradas',
      value: metricas.peticoes.total,
      detail:
        metricas.peticoes.esteMes > 0
          ? `+${metricas.peticoes.esteMes} este mês`
          : metricas.peticoes.total === 0
            ? 'Comece agora'
            : 'Nenhuma este mês',
      detailColor: metricas.peticoes.esteMes > 0 ? '#22C55E' : isLight ? '#6B6457' : '#A39B8C',
      href: '/documentos',
    },
    {
      icon: Users,
      label: 'Clientes ativos',
      value: metricas.clientes.total,
      detail:
        metricas.clientes.esteMes > 0
          ? `+${metricas.clientes.esteMes} este mês`
          : metricas.clientes.total === 0
            ? 'Nenhum ainda'
            : 'Nenhum este mês',
      detailColor: metricas.clientes.esteMes > 0 ? '#22C55E' : isLight ? '#6B6457' : '#A39B8C',
      href: '/clientes',
    },
    {
      icon: ListTodo,
      label: 'Tarefas abertas',
      value: metricas.tarefas.abertas,
      detail:
        metricas.tarefas.atrasadas > 0
          ? `${metricas.tarefas.atrasadas} atrasadas`
          : metricas.tarefas.abertas === 0
            ? 'Nenhuma aberta'
            : 'Nenhuma atrasada',
      detailColor: metricas.tarefas.atrasadas > 0 ? '#EF4444' : '#22C55E',
      href: '/tarefas',
    },
    {
      icon: CalendarClock,
      label: 'Prazos esta semana',
      value: metricas.prazos.estaSemana,
      detail: metricas.prazos.proximo
        ? `próximo: ${metricas.prazos.proximo}`
        : 'Nenhum esta semana',
      detailColor: isLight ? '#6B6457' : '#A39B8C',
      href: '/prazos',
    },
    {
      icon: Clock,
      label: 'Tempo economizado',
      value: metricas.tempoEconomizadoHoras,
      suffix: 'h',
      detail: 'Estimativa (2h / petição)',
      detailColor: isLight ? '#6B6457' : '#A39B8C',
      href: '/documentos',
      tooltip: 'estimativa',
    },
  ] as const

  void clientCount

  return (
    <div className="w-full max-w-none pb-6 px-0">
      {progressoCadastro && (
        <BannerCadastroIncompleto progresso={progressoCadastro} isLight={isLight} />
      )}
      <LegalUpdateNotice isLight={isLight} />
      {/* HERO */}
      <div
        className="relative mb-6 rounded-3xl overflow-hidden"
        style={{
          background: isLight ? '#FFFFFF' : '#0A0A0A',
          border: isLight ? '1px solid rgba(212,175,55,0.18)' : '1px solid rgba(212,175,55,0.12)',
        }}
      >
        <div className="absolute inset-0 pointer-events-none" aria-hidden>
          {themeMounted && (
            <img
              src={isLight ? '/hero-bg-light.png' : '/hero-bg.png'}
              alt=""
              className="absolute inset-0 w-full h-full object-cover object-center"
              style={{ opacity: isLight ? 0.35 : 0.45 }}
            />
          )}
          <div
            className="absolute inset-0"
            style={{
              background: isLight
                ? 'linear-gradient(105deg, rgba(255,255,255,0.97) 0%, rgba(255,255,255,0.88) 45%, rgba(255,248,230,0.75) 100%)'
                : 'linear-gradient(105deg, rgba(10,10,10,0.94) 0%, rgba(10,10,10,0.82) 50%, rgba(10,10,10,0.55) 100%)',
            }}
          />
        </div>

        <div className="relative grid grid-cols-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)] gap-5 lg:gap-6 p-6 sm:p-8 lg:p-10 items-stretch">
          <div className="flex flex-col gap-5 lg:gap-6 min-w-0">
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              <h1 className="text-3xl md:text-4xl font-black" style={{ color: heroText }}>
                Olá, Dr. {firstName} 👋
              </h1>
            </motion.div>

            <GlassCard
              gold
              intensity={0.6}
              className="flex-1 min-h-0"
              style={{ padding: 24 }}
              contentClassName="flex flex-col h-full"
            >
              <div className="flex items-start gap-3">
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0"
                  style={{ background: 'rgba(212,175,55,0.18)', border: '1px solid rgba(212,175,55,0.35)' }}
                >
                  <Brain size={26} color="#D4AF37" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-xl" style={{ color: heroText }}>
                    {totalDocs === 0 ? 'Gere sua primeira petição' : 'Nova petição'}
                  </h3>
                  <p className="text-xs mt-1.5" style={{ color: heroMuted }}>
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
                className="mt-5 inline-flex items-center justify-center gap-2 w-full text-sm px-5 py-3.5 rounded-xl font-bold transition-all hover:brightness-105"
                style={{
                  background: 'var(--form-btn-primary-bg, #D9A21B)',
                  color: 'var(--form-btn-primary-text, #18213A)',
                  boxShadow: '0 4px 20px rgba(217,162,27,0.35)',
                }}
              >
                Gerar petição <ArrowRight size={16} />
              </button>

              <div
                className="mt-5 pt-4 border-t flex flex-col sm:flex-row sm:flex-wrap gap-2"
                style={{ borderColor: isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)' }}
              >
                <span
                  className="text-[10px] font-bold tracking-widest w-full sm:w-auto sm:mr-1 self-center"
                  style={{ color: heroMuted }}
                >
                  ATALHOS
                </span>
                {beneficiosRapidos.map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      void runWithPeticaoGate(() => {
                        router.push(`/agentes?agent=${key}`)
                      })
                    }}
                    className="text-[11px] font-semibold px-3 py-1.5 rounded-lg transition-colors hover:brightness-105 text-center sm:text-left"
                    style={{
                      color: isLight ? '#7A5A10' : '#E8C96A',
                      background: isLight ? 'rgba(212,175,55,0.14)' : 'rgba(212,175,55,0.12)',
                      border: isLight ? '1px solid rgba(212,175,55,0.35)' : '1px solid rgba(212,175,55,0.22)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </GlassCard>
          </div>

          <GlassCard
            intensity={0.45}
            className="flex flex-col min-h-0 h-full"
            style={{ padding: 16 }}
            contentClassName="flex flex-col h-full"
          >
            <h3 className="font-bold mb-3 text-sm flex-shrink-0" style={{ color: heroText }}>
              Ações Rápidas
            </h3>
            <div className="space-y-2 flex-1 flex flex-col justify-start">
              {acoesRapidas.map(({ href, icon: Icon, label }) => {
                const className =
                  'group flex items-center gap-3 p-2.5 rounded-xl transition-all duration-200 hover:bg-white/5 w-full min-h-[44px]'
                const style = {
                  border: isLight ? '1px solid rgba(0,0,0,0.06)' : '1px solid rgba(255,255,255,0.05)',
                } as const
                const inner = (
                  <>
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-110"
                      style={{ background: 'rgba(212,175,55,0.12)' }}
                    >
                      <Icon size={15} color="#D4AF37" />
                    </div>
                    <span className="text-xs font-medium flex-1 text-left min-w-0" style={{ color: heroText }}>
                      {label}
                    </span>
                    <ArrowRight
                      size={13}
                      color={isLight ? '#999' : '#555'}
                      className="flex-shrink-0 group-hover:translate-x-1 transition-transform"
                    />
                  </>
                )
                if (href === '/agentes') {
                  return (
                    <button
                      key={label}
                      type="button"
                      className={className}
                      style={style}
                      onClick={() => {
                        void runWithPeticaoGate(() => {
                          router.push(href)
                        })
                      }}
                    >
                      {inner}
                    </button>
                  )
                }
                return (
                  <Link key={label} href={href} className={className} style={style}>
                    {inner}
                  </Link>
                )
              })}

              <button
                type="button"
                onClick={() => setOpenSupport(true)}
                className="group flex items-center gap-3 p-2.5 rounded-xl transition-all duration-200 hover:bg-white/5 w-full min-h-[44px] text-left"
                style={{
                  border: isLight ? '1px solid rgba(0,0,0,0.06)' : '1px solid rgba(255,255,255,0.05)',
                  background: 'transparent',
                }}
              >
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-110"
                  style={{ background: 'rgba(212,175,55,0.12)' }}
                >
                  <Headphones size={15} color="#D4AF37" />
                </div>
                <span className="text-xs font-medium flex-1 text-left min-w-0" style={{ color: heroText }}>
                  Fale com o suporte
                </span>
                <ArrowRight
                  size={13}
                  color={isLight ? '#999' : '#555'}
                  className="flex-shrink-0 group-hover:translate-x-1 transition-transform"
                />
              </button>
            </div>
          </GlassCard>
        </div>
      </div>

      {/* LINHA DE INDICADORES */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 mb-6">
        {indicatorCards.map((s, i) => (
          <StatCard
            key={s.label}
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
        ))}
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
              <YAxis stroke="#555" fontSize={11} tickLine={false} axisLine={false} />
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
      <SupportChat defaultOpen={openSupport} />
    </div>
  )
}
