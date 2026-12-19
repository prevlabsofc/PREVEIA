'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  CalendarClock,
  Clock,
  FileText,
  ListTodo,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts'
import {
  CascataAposSaudacao,
  SaudacaoAnimada,
} from '@/components/dashboard/SaudacaoAnimada'
import {
  PeticoesStatusDonut,
  type StatusSlice,
} from '@/components/dashboard/PeticoesStatusDonut'
import { StatCard } from '@/components/dashboard/StatCard'
import type { DashboardMetricas } from '@/lib/dashboard-metricas'
import { usePeticaoGate } from '@/components/peticao/PeticaoGateProvider'

type Doc = {
  id: string
  title?: string | null
  type?: string | null
  agent_type?: string | null
  client_name?: string | null
  created_at: string
}

type Props = {
  isLight: boolean
  saudacao: string
  /** Uma vez por sessão — vem do pai para não conflitar com desktop. */
  animateSaudacao?: boolean
  metricas: DashboardMetricas
  statusSlices: StatusSlice[]
  chartData: { dia: string; docs: number }[]
  periodo: '7d' | '14d' | '30d'
  onPeriodo: (p: '7d' | '14d' | '30d') => void
  chartResumo: { total: number; media: number; melhor: string }
  beneficiosRapidos: readonly { key: string; label: string }[]
  ultimasPeticoes: Doc[]
}

export function DashboardMobile({
  isLight,
  saudacao,
  animateSaudacao = false,
  metricas,
  statusSlices,
  chartData,
  periodo,
  onPeriodo,
  chartResumo,
  beneficiosRapidos,
  ultimasPeticoes,
}: Props) {
  const router = useRouter()
  const { runWithPeticaoGate } = usePeticaoGate()

  const heroText = isLight ? '#18213A' : '#F5F0E6'
  const heroMuted = isLight ? '#6B6457' : '#A1A1AA'
  const cardBg = isLight ? '#FFFFFF' : '#16181D'
  const cardBorder = isLight ? '#EADFC4' : 'rgba(255,255,255,0.07)'
  const mutedDetail = isLight ? '#6B6457' : '#9CA3AF'

  const selos = [
    { icon: ShieldCheck, label: 'Revisão humana' },
    { icon: FileText, label: 'PDF e DOCX' },
    { icon: ShieldCheck, label: 'Dados protegidos' },
  ]

  const indicatorCards = [
    {
      icon: FileText,
      label: 'Petições',
      value: metricas.peticoes.total,
      href: '/documentos',
    },
    {
      icon: Users,
      label: 'Clientes',
      value: metricas.clientes.total,
      href: '/clientes',
    },
    {
      icon: ListTodo,
      label: 'Tarefas',
      value: metricas.tarefas.abertas,
      href: '/tarefas',
    },
    {
      icon: CalendarClock,
      label: 'Prazos',
      value: metricas.prazos.estaSemana,
      href: '/prazos',
    },
    {
      icon: Clock,
      label: 'Tempo econ.',
      value: metricas.tempoEconomizadoHoras,
      suffix: 'h',
      href: '/documentos',
    },
  ] as const

  return (
    <div className="md:hidden space-y-4 overflow-x-hidden">
      {/* Hero */}
      <div
        className="relative rounded-2xl p-5 overflow-hidden"
        style={{
          background: isLight
            ? 'linear-gradient(135deg, #FBF7EE 0%, #F5E6C4 55%, #F0D9A0 100%)'
            : 'linear-gradient(135deg, #1A1810 0%, #241E12 55%, #2A2214 100%)',
          border: isLight ? '1px solid #EADFC4' : '1px solid rgba(217,162,27,0.18)',
        }}
      >
        {/* Marca decorativa */}
        <div
          className="pointer-events-none absolute -right-4 -bottom-6 opacity-[0.12]"
          aria-hidden
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={140} height={140} style={{ objectFit: 'contain' }} />
        </div>

        <SaudacaoAnimada
          texto={saudacao}
          animate={animateSaudacao}
          className="font-bold tracking-tight leading-tight relative z-[1]"
          style={{ color: heroText, fontSize: 26 }}
        />

        <CascataAposSaudacao animate={animateSaudacao} index={0} className="relative z-[1]">
          <p className="text-sm mt-2" style={{ color: heroMuted }}>
            Sua próxima petição em minutos.
          </p>
        </CascataAposSaudacao>

        <CascataAposSaudacao animate={animateSaudacao} index={1} className="relative z-[1] mt-4">
          <button
            type="button"
            onClick={() => {
              void runWithPeticaoGate(() => {
                router.push('/gerar-peca?tab=fluxos')
              })
            }}
            className="btn-gold inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold"
          >
            Gerar petição
          </button>
        </CascataAposSaudacao>

        <CascataAposSaudacao animate={animateSaudacao} index={2} className="relative z-[1] mt-4">
          <div className="flex flex-wrap gap-1.5">
            {selos.map(({ icon: Icon, label }) => (
              <span
                key={label}
                className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-1 rounded-lg"
                style={{
                  background: isLight ? 'rgba(24,33,58,0.06)' : 'rgba(255,255,255,0.08)',
                  color: heroMuted,
                }}
              >
                <Icon size={11} />
                {label}
              </span>
            ))}
          </div>
        </CascataAposSaudacao>
      </div>

      {/* Chips atalhos */}
      <div className="-mx-4 px-4 overflow-x-auto scroll-smooth">
        <div className="flex gap-2 w-max pb-0.5">
          {beneficiosRapidos.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                void runWithPeticaoGate(() => {
                  router.push(`/agentes?agent=${key}`)
                })
              }}
              className="text-[11px] font-medium px-3 py-1.5 rounded-full whitespace-nowrap"
              style={{
                color: isLight ? '#3F3F46' : '#E4E4E7',
                background: isLight ? '#FFFFFF' : cardBg,
                border: `1px solid ${cardBorder}`,
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Stats: 3 no topo; 2ª linha = donut (2 cols) + coluna com 2 cards */}
      <div className="grid grid-cols-3 gap-2.5">
        {indicatorCards.slice(0, 3).map((s, i) => (
          <StatCard
            key={s.label}
            icon={s.icon}
            label={s.label}
            value={s.value}
            suffix={'suffix' in s ? s.suffix : ''}
            href={s.href}
            index={i}
            isLight={isLight}
          />
        ))}
        <div className="col-span-2 min-w-0">
          <PeticoesStatusDonut data={statusSlices} isLight={isLight} />
        </div>
        <div className="flex flex-col gap-2.5 min-w-0">
          {indicatorCards.slice(3).map((s, i) => (
            <StatCard
              key={s.label}
              icon={s.icon}
              label={s.label}
              value={s.value}
              suffix={'suffix' in s ? s.suffix : ''}
              href={s.href}
              index={i + 3}
              isLight={isLight}
            />
          ))}
        </div>
      </div>

      {/* Gráfico */}
      <div
        className="rounded-2xl p-4"
        style={{
          background: cardBg,
          border: `1px solid ${cardBorder}`,
        }}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="text-sm font-bold" style={{ color: heroText }}>
            Petições por dia
          </h3>
          <div className="flex gap-1" role="tablist" aria-label="Período">
            {(['7d', '14d', '30d'] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={periodo === p}
                onClick={() => onPeriodo(p)}
                className="px-2.5 py-1 rounded-full text-[10px] font-semibold"
                style={{
                  background: periodo === p ? 'rgba(217,162,27,0.18)' : 'transparent',
                  color: periodo === p ? '#D9A21B' : mutedDetail,
                }}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
        {chartResumo.total === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-6 text-center">
            <p className="text-xs" style={{ color: mutedDetail }}>
              Você ainda não gerou petições
            </p>
            <button
              type="button"
              onClick={() => {
                void runWithPeticaoGate(() => {
                  router.push('/gerar-peca?tab=fluxos')
                })
              }}
              className="btn-gold inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs"
            >
              Gerar primeira petição
            </button>
          </div>
        ) : (
          <>
            <p className="text-[11px] mb-3" style={{ color: mutedDetail }}>
              Total {chartResumo.total} · Média/dia {chartResumo.media} · Melhor dia{' '}
              {chartResumo.melhor}
            </p>
            <ResponsiveContainer width="100%" height={160}>
              <LineChart data={chartData}>
                <XAxis dataKey="dia" stroke="#555" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis
                  stroke="#555"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                  width={24}
                />
                <Tooltip
                  contentStyle={{
                    background: isLight ? '#fff' : 'rgba(20,18,10,0.95)',
                    border: '1px solid rgba(212,175,55,0.3)',
                    borderRadius: 12,
                    fontSize: 11,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="docs"
                  stroke="var(--action-primary, #D4AF37)"
                  strokeWidth={2.5}
                  dot={{ fill: 'var(--action-primary, #D4AF37)', r: 3 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </>
        )}
      </div>

      {/* Últimas petições */}
      <div
        className="rounded-2xl p-4"
        style={{ background: cardBg, border: `1px solid ${cardBorder}` }}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold" style={{ color: heroText }}>
            Últimas petições
          </h3>
          <Link href="/documentos" className="text-[11px] font-semibold" style={{ color: '#D9A21B' }}>
            Ver todas
          </Link>
        </div>
        {ultimasPeticoes.length === 0 ? (
          <p className="text-xs py-4 text-center" style={{ color: mutedDetail }}>
            Nenhuma petição ainda
          </p>
        ) : (
          <ul className="divide-y" style={{ borderColor: isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)' }}>
            {ultimasPeticoes.map((d) => (
              <li key={d.id}>
                <Link
                  href={`/documentos/${d.id}`}
                  className="flex items-center gap-2 py-2.5 text-xs"
                  style={{ color: heroText }}
                >
                  <FileText size={14} color="#D9A21B" className="flex-shrink-0" />
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {d.client_name || 'Cliente'}
                    <span style={{ color: mutedDetail }}>
                      {' '}
                      · {d.title || d.agent_type || d.type || 'Petição'}
                    </span>
                  </span>
                  <span className="flex-shrink-0 tabular-nums" style={{ color: mutedDetail }}>
                    {new Date(d.created_at).toLocaleDateString('pt-BR')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
