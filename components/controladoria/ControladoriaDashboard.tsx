'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { motion } from 'framer-motion'
import {
  AlertTriangle,
  BarChart3,
  CheckSquare,
  FileText,
  RefreshCw,
  Users,
  type LucideIcon,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { GlassCard } from '@/components/GlassCard'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageTitle } from '@/components/ui/PageTitle'
import { StatCard } from '@/components/dashboard/StatCard'
import {
  calcularControladoria,
  formatarHoras,
  formatarPct,
  horasParaDias,
  type ResumoControladoria,
} from '@/lib/controladoria-metrics'
import { useOfficeScope } from '@/components/office/OfficeProvider'
import { useMembroPerfil } from '@/components/equipe/MembroPerfilProvider'
import { carregarMembrosEscritorio } from '@/lib/equipe'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

const CACHE_TTL_MS = 60_000

/** Paleta Marple: dourado principal + neutros secundários. */
const CHART_FILLS = ['#D4AF37', '#C4A35A', '#A89060', '#8A8478', '#6B6457', '#5A5548']

type CacheEntry = {
  key: string
  at: number
  resumo: ResumoControladoria
  aviso: string | null
}

let controladoriaCache: CacheEntry | null = null

/** Rótulos curtos para eixo Y (barras horizontais — sem rotação). */
function abreviarEtapa(label: string): string {
  if (label.length <= 14) return label
  const parts = label.split('/')
  if (parts.length === 2) {
    const a = parts[0]!.trim().slice(0, 7)
    const b = parts[1]!.trim().slice(0, 5)
    return `${a}/${b}`
  }
  return `${label.slice(0, 12)}…`
}

function useIsLight() {
  const [isLight, setIsLight] = useState(false)
  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])
  return isLight
}

function BarraHorizontal({
  valor,
  max,
  color,
}: {
  valor: number
  max: number
  color: string
}) {
  const pct = max > 0 ? Math.min(100, (valor / max) * 100) : 0
  return (
    <div className="h-2 rounded-full overflow-hidden" style={{ background: `${color}22` }}>
      <div
        className="h-full rounded-full transition-[width] duration-500"
        style={{ width: `${pct}%`, background: color }}
      />
    </div>
  )
}

function SecaoTitulo({
  titulo,
  subtitulo,
  isLight,
}: {
  titulo: string
  subtitulo: string
  isLight: boolean
}) {
  return (
    <div className="mb-3">
      <h2 className="text-base font-bold" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
        {titulo}
      </h2>
      <p className="text-[11px] mt-0.5 leading-relaxed" style={{ color: isLight ? '#6B6B6B' : '#888' }}>
        {subtitulo}
      </p>
    </div>
  )
}

type ChartRow = {
  stage: string
  label: string
  short: string
  valor: number
  fill: string
}

function ChartTooltip({
  active,
  payload,
  unidade,
}: {
  active?: boolean
  payload?: Array<{ payload?: ChartRow; value?: number }>
  unidade: 'pct' | 'permanencia'
}) {
  if (!active || !payload?.length) return null
  const row = payload[0]?.payload
  if (!row) return null
  const valorTxt =
    unidade === 'pct'
      ? formatarPct(row.valor)
      : formatarHoras(row.valor * 24)
  return (
    <div
      className="rounded-xl px-3 py-2 text-xs shadow-lg"
      style={{
        background: 'var(--tooltip-bg, rgba(20,18,10,0.95))',
        border: '1px solid rgba(212,175,55,0.3)',
        color: 'var(--tooltip-fg, #fff)',
      }}
    >
      <div className="font-semibold mb-0.5">{row.label}</div>
      <div style={{ color: '#D4AF37' }}>{valorTxt}</div>
    </div>
  )
}

const RESUMO_ZERADO = calcularControladoria([], [], [])

export function ControladoriaDashboard() {
  const isLight = useIsLight()
  const { officeIds } = useOfficeScope()
  const { openMemberProfile } = useMembroPerfil()
  const [loading, setLoading] = useState(true)
  const [aviso, setAviso] = useState<string | null>(null)
  const [resumo, setResumo] = useState<ResumoControladoria>(RESUMO_ZERADO)
  const carregandoRef = useRef(false)
  const scopeKey = officeIds.join(',')

  useEffect(() => {
    let cancelado = false

    async function load() {
      if (carregandoRef.current) return

      const cacheHit =
        controladoriaCache &&
        controladoriaCache.key === scopeKey &&
        Date.now() - controladoriaCache.at < CACHE_TTL_MS

      if (cacheHit && controladoriaCache) {
        setResumo(controladoriaCache.resumo)
        setAviso(controladoriaCache.aviso)
        setLoading(false)
        return
      }

      carregandoRef.current = true
      setLoading(true)
      setAviso(null)
      let avisoLocal: string | null = null

      try {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (!user) {
          if (!cancelado) {
            setAviso('Sessão expirada. Faça login novamente.')
            setResumo(RESUMO_ZERADO)
          }
          return
        }

        const { data: me, error: meErr } = await supabase
          .from('lawyers')
          .select('id, office_id, name')
          .eq('id', user.id)
          .maybeSingle()

        if (meErr || !me) {
          console.error('[controladoria] lawyers:', meErr?.message)
          if (!cancelado) {
            setAviso('Não foi possível carregar o perfil. Exibindo métricas zeradas.')
            setResumo(RESUMO_ZERADO)
          }
          return
        }

        const scopeIds = officeIds.length > 0 ? officeIds : me.office_id ? [me.office_id] : []
        if (scopeIds.length === 0) {
          const r = calcularControladoria([], [], [
            { id: me.id, name: (me.name as string) || 'Você' },
          ])
          if (!cancelado) setResumo(r)
          controladoriaCache = { key: scopeKey, at: Date.now(), resumo: r, aviso: null }
          return
        }

        const base = await carregarMembrosEscritorio(supabase, user.id, scopeIds)
        let team: { id: string; name: string | null }[] = base.map((m) => ({
          id: m.id,
          name: m.name,
        }))
        if (team.length === 0) {
          team = [{ id: me.id, name: (me.name as string) || 'Você' }]
        }

        const membros = team.map((m) => ({
          id: m.id as string,
          name: (m.name as string) || null,
        }))
        const memberIds = membros.map((m) => m.id)
        if (memberIds.length === 0) {
          if (!cancelado) setResumo(calcularControladoria([], [], []))
          return
        }

        const desde30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()

        // Uma única rodada — só colunas confirmadas (sem stage/type/sexo inválidos)
        const [clientesRes, documentosRes, tasksRes] = await Promise.all([
          supabase
            .from('clients')
            .select('id, name, created_at, updated_at, lawyer_id, zone, status, is_exemplo')
            .in('lawyer_id', memberIds),
          supabase
            .from('documents')
            .select('id, lawyer_id, client_id, created_at, is_exemplo, title')
            .in('lawyer_id', memberIds),
          supabase
            .from('tasks')
            .select('responsavel_id')
            .in('office_id', scopeIds)
            .eq('status', 'concluida')
            .gte('concluida_em', desde30)
            .in('responsavel_id', memberIds),
        ])

        type CliRow = {
          id: string
          name?: string | null
          created_at?: string | null
          updated_at?: string | null
          lawyer_id?: string | null
          zone?: string | null
          status?: string | null
          is_exemplo?: boolean | null
        }
        let clientes: CliRow[] = []
        if (clientesRes.error) {
          console.error('[controladoria] clients:', clientesRes.error.message)
        } else {
          clientes = (clientesRes.data || []) as CliRow[]
        }
        clientes = clientes.filter((c) => {
          if (c.is_exemplo === true) return false
          const nome = String(c.name || '')
          if (/maria exemplo/i.test(nome) && /fictíc/i.test(nome)) return false
          return true
        })

        type DocRow = {
          id: string
          lawyer_id?: string | null
          client_id?: string | null
          created_at?: string | null
          is_exemplo?: boolean | null
          title?: string | null
        }
        let documentos: DocRow[] = []
        if (documentosRes.error) {
          console.error('[controladoria] documents:', documentosRes.error.message)
        } else {
          documentos = (documentosRes.data || []) as DocRow[]
        }
        documentos = documentos.filter(
          (d) =>
            d.is_exemplo !== true &&
            !/^\[exemplo\]/i.test(String(d.title || '').trim()),
        )

        let taskRows = (tasksRes.data as { responsavel_id: string }[]) || []
        if (tasksRes.error) {
          console.warn('[controladoria] tasks:', tasksRes.error.message)
          taskRows = []
        }

        if (cancelado) return

        if (clientes.length === 0 && documentos.length === 0) {
          avisoLocal = 'Sem dados operacionais ou consultas indisponíveis.'
        } else if (documentos.length === 0) {
          avisoLocal = 'Documentos indisponíveis. Petições exibidas como 0.'
        }

        const tarefasPorMembro: Record<string, number> = {}
        for (const t of taskRows) {
          tarefasPorMembro[t.responsavel_id] = (tarefasPorMembro[t.responsavel_id] || 0) + 1
        }

        const r = calcularControladoria(
          clientes.map((c) => ({
            ...c,
            nome: c.name,
            last_contact_at: c.updated_at ?? null,
            // Funil: coluna stage pode não estar em todas as bases; default no cálculo
            etapa_funil: null,
            stage: null,
          })),
          documentos,
          membros,
          Date.now(),
          tarefasPorMembro,
        )

        controladoriaCache = {
          key: scopeKey,
          at: Date.now(),
          resumo: r,
          aviso: avisoLocal,
        }
        setResumo(r)
        setAviso(avisoLocal)
      } catch (err) {
        console.error('[controladoria] load:', err)
        if (!cancelado) {
          setAviso('Falha ao montar a controladoria. Exibindo métricas zeradas.')
          setResumo(RESUMO_ZERADO)
        }
      } finally {
        carregandoRef.current = false
        if (!cancelado) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelado = true
    }
  }, [scopeKey, officeIds])

  if (loading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div
          className="w-8 h-8 rounded-full border-2 animate-spin"
          style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
        />
      </div>
    )
  }

  const maxPermanencia = Math.max(
    ...resumo.porEtapa.map((e) => e.permanenciaMediaHoras ?? 0),
    1
  )
  const maxRetrabalho = Math.max(...resumo.porEtapa.map((e) => e.taxaRetrabalhoPct ?? 0), 1)
  const maxDocsMembro = Math.max(...resumo.porMembro.map((m) => m.documentos), 1)

  const chartRetrabalho: ChartRow[] = resumo.porEtapa.map((e, i) => ({
    stage: e.stage,
    label: e.label,
    short: abreviarEtapa(e.label),
    valor: e.taxaRetrabalhoPct ?? 0,
    fill: CHART_FILLS[i % CHART_FILLS.length],
  }))

  const chartPermanencia: ChartRow[] = resumo.porEtapa.map((e, i) => ({
    stage: e.stage,
    label: e.label,
    short: abreviarEtapa(e.label),
    valor: horasParaDias(e.permanenciaMediaHoras),
    fill: CHART_FILLS[i % CHART_FILLS.length],
  }))

  const stats: {
    icon: LucideIcon
    label: string
    value: string | number
    growth: string
    growthColor?: string
    tooltip?: string
  }[] = [
    {
      icon: Users,
      label: 'Clientes no funil',
      value: resumo.totalClientes,
      growth: 'Ativos do escritório',
    },
    {
      icon: FileText,
      label: 'Petições geradas',
      value: resumo.totalDocumentos,
      growth: 'Total do escritório',
    },
    {
      icon: CheckSquare,
      label: 'Tarefas concluídas',
      value: resumo.porMembro.reduce((s, m) => s + (m.tarefasConcluidas || 0), 0),
      growth: 'Últimos 30 dias',
    },
    {
      icon: RefreshCw,
      label: 'Retrabalho geral',
      value:
        resumo.totalClientes < 5
          ? '—'
          : formatarPct(resumo.taxaRetrabalhoGeralPct ?? 0),
      growth:
        resumo.totalClientes < 5
          ? 'Amostra insuficiente (< 5 clientes)'
          : 'Clientes com 2+ petições',
      growthColor: '#F59E0B',
      tooltip:
        resumo.totalClientes < 5
          ? 'Retrabalho geral só é exibido com 5 ou mais clientes no funil — amostras menores distorcem o percentual.'
          : undefined,
    },
  ]

  const gridStroke = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)'
  const tickFill = isLight ? '#8A8478' : '#888'
  const tooltipCssVars = {
    ['--tooltip-bg' as string]: isLight ? '#fff' : 'rgba(20,18,10,0.95)',
    ['--tooltip-fg' as string]: isLight ? '#1E1E1E' : '#fff',
  } as CSSProperties

  const yAxisCategoryProps = {
    type: 'category' as const,
    dataKey: 'short' as const,
    width: 96,
    tick: { fontSize: 10, fill: tickFill },
    axisLine: false as const,
    tickLine: false as const,
  }

  const eixoRetrabalhoMax = Math.ceil(Math.max(maxRetrabalho, 10) / 10) * 10
  const eixoPermanenciaMax = Math.max(
    1,
    Math.ceil(Math.max(...chartPermanencia.map((r) => r.valor), 1)),
  )

  return (
    <PageContainer
      title={<PageTitle icon={BarChart3} accent="Controladoria" />}
      subtitle="Acompanhe o funil do escritório: retrabalho, tempo em cada etapa e produtividade da equipe."
    >
      {aviso ? (
        <div
          className="mb-4 flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm"
          style={{
            background: 'rgba(245,158,11,0.12)',
            border: '1px solid rgba(245,158,11,0.35)',
            color: isLight ? '#92400E' : '#FBBF24',
          }}
        >
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>{aviso}</span>
        </div>
      ) : null}

      {resumo.totalClientes === 0 && resumo.totalDocumentos === 0 ? (
        <GlassCard intensity={1.05} style={{ padding: 16, marginBottom: 16 }}>
          <div className="flex items-center gap-3">
            <BarChart3 size={22} color="#D4AF37" className="shrink-0 opacity-80" />
            <p className="text-sm" style={{ color: isLight ? '#6B6B6B' : '#888' }}>
              Sem dados operacionais ainda — cards abaixo em{' '}
              <span className="font-semibold" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
                0 / 0%
              </span>
              . Cadastre clientes e gere petições para popular as métricas.
            </p>
          </div>
        </GlassCard>
      ) : null}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {stats.map((s, i) => (
          <StatCard
            key={s.label}
            icon={s.icon}
            label={s.label}
            value={s.value}
            detail={s.growth}
            detailColor={s.growthColor}
            tooltip={s.tooltip}
            index={i}
            isLight={isLight}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6" style={tooltipCssVars}>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <GlassCard intensity={1.1} style={{ padding: 18 }}>
            <SecaoTitulo
              isLight={isLight}
              titulo="Retrabalho por etapa"
              subtitulo="Clientes da etapa com 2 ou mais petições geradas."
            />
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={chartRetrabalho}
                  margin={{ top: 8, right: 16, left: 4, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, eixoRetrabalhoMax]}
                    tick={{ fontSize: 10, fill: tickFill }}
                    axisLine={false}
                    tickLine={false}
                    unit="%"
                    allowDecimals={false}
                    tickCount={5}
                    tickFormatter={(v: number) => String(Math.round(Number(v)))}
                  />
                  <YAxis {...yAxisCategoryProps} />
                  <Tooltip
                    cursor={{ fill: isLight ? 'rgba(212,175,55,0.06)' : 'rgba(212,175,55,0.08)' }}
                    content={<ChartTooltip unidade="pct" />}
                  />
                  <Bar dataKey="valor" radius={[0, 6, 6, 0]} maxBarSize={22} isAnimationActive={false}>
                    {chartRetrabalho.map((e) => (
                      <Cell key={e.stage} fill={e.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-3 space-y-2">
              {resumo.porEtapa.map((e, i) => (
                <li key={e.stage} className="flex items-center justify-between gap-3 text-xs">
                  <span style={{ color: isLight ? '#4F4F4F' : '#bbb' }}>
                    {e.label}
                    <span className="ml-1 opacity-60">({e.clientes})</span>
                  </span>
                  <span
                    className="font-semibold tabular-nums"
                    style={{ color: CHART_FILLS[i % CHART_FILLS.length] }}
                  >
                    {formatarPct(e.taxaRetrabalhoPct ?? 0)}
                    {e.comRetrabalho > 0 ? (
                      <span className="ml-1 font-normal opacity-70">
                        · {e.comRetrabalho} c/ retrabalho
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </GlassCard>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
        >
          <GlassCard intensity={1.1} style={{ padding: 18 }}>
            <SecaoTitulo
              isLight={isLight}
              titulo="Permanência média por etapa"
              subtitulo="Tempo médio que os clientes estão na etapa atual."
            />
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={chartPermanencia}
                  margin={{ top: 8, right: 16, left: 4, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, eixoPermanenciaMax]}
                    tick={{ fontSize: 10, fill: tickFill }}
                    axisLine={false}
                    tickLine={false}
                    unit=" d"
                    allowDecimals={false}
                    tickCount={5}
                    tickFormatter={(v: number) => String(Math.round(Number(v)))}
                  />
                  <YAxis {...yAxisCategoryProps} />
                  <Tooltip
                    cursor={{ fill: isLight ? 'rgba(212,175,55,0.06)' : 'rgba(212,175,55,0.08)' }}
                    content={<ChartTooltip unidade="permanencia" />}
                  />
                  <Bar dataKey="valor" radius={[0, 6, 6, 0]} maxBarSize={22} isAnimationActive={false}>
                    {chartPermanencia.map((e) => (
                      <Cell key={e.stage} fill={e.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-3 space-y-2.5">
              {resumo.porEtapa.map((e, i) => (
                <li key={e.stage}>
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span style={{ color: isLight ? '#4F4F4F' : '#bbb' }}>{e.label}</span>
                    <span
                      className="font-semibold tabular-nums"
                      style={{ color: CHART_FILLS[i % CHART_FILLS.length] }}
                    >
                      {formatarHoras(e.permanenciaMediaHoras ?? 0)}
                    </span>
                  </div>
                  <BarraHorizontal
                    valor={e.permanenciaMediaHoras ?? 0}
                    max={maxPermanencia}
                    color={CHART_FILLS[i % CHART_FILLS.length]}
                  />
                </li>
              ))}
            </ul>
          </GlassCard>
        </motion.div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08 }}
        className="mb-6"
      >
        <GlassCard intensity={1.1} style={{ padding: 18 }}>
          <SecaoTitulo
            isLight={isLight}
            titulo="Gargalos do funil"
            subtitulo="Etapas abertas com maior tempo médio — casos parados há mais tempo."
          />
          {resumo.gargalos.length === 0 ? (
            <p className="text-sm py-6 text-center" style={{ color: isLight ? '#6B6B6B' : '#888' }}>
              Nenhum gargalo detectado no momento.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {resumo.gargalos.map((g, i) => (
                <div
                  key={g.stage}
                  className="rounded-2xl p-3"
                  style={{
                    background: isLight ? 'rgba(212,175,55,0.08)' : 'rgba(212,175,55,0.1)',
                    border: '1px solid rgba(212,175,55,0.25)',
                  }}
                >
                  <div
                    className="text-[10px] font-bold uppercase tracking-wide mb-1"
                    style={{ color: '#D4AF37' }}
                  >
                    #{i + 1} gargalo
                  </div>
                  <div
                    className="text-sm font-semibold mb-1"
                    style={{ color: isLight ? '#1E1E1E' : '#fff' }}
                  >
                    {g.label}
                  </div>
                  <div className="text-lg font-black tabular-nums" style={{ color: '#D4AF37' }}>
                    {formatarHoras(g.permanenciaMediaHoras)}
                  </div>
                  <div className="text-[10px] mt-1" style={{ color: isLight ? '#6B6B6B' : '#888' }}>
                    {g.clientes} cliente{g.clientes === 1 ? '' : 's'} · retrabalho{' '}
                    {formatarPct(g.taxaRetrabalhoPct)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <GlassCard intensity={1.1} style={{ padding: 18 }}>
          <SecaoTitulo
            isLight={isLight}
            titulo="Desempenho da equipe"
            subtitulo="Petições geradas e clientes sob responsabilidade de cada membro."
          />
          {resumo.porMembro.length === 0 ? (
            <p className="text-sm py-6 text-center" style={{ color: isLight ? '#6B6B6B' : '#888' }}>
              Nenhum membro no escritório.
            </p>
          ) : (
            <div className="overflow-x-auto -mx-1">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead>
                  <tr
                    className="text-[10px] uppercase tracking-wide"
                    style={{ color: isLight ? '#8A8A8A' : '#666' }}
                  >
                    <th className="font-semibold pb-2 pl-1">Membro</th>
                    <th className="font-semibold pb-2 text-right">Petições</th>
                    <th className="font-semibold pb-2 text-right">Tarefas 30d</th>
                    <th className="font-semibold pb-2 text-right">Clientes</th>
                    <th className="font-semibold pb-2 text-right">Retrabalho</th>
                    <th className="font-semibold pb-2 text-right pr-1">Permanência</th>
                  </tr>
                </thead>
                <tbody>
                  {resumo.porMembro.map((m) => (
                    <tr
                      key={m.id}
                      className="border-t"
                      style={{ borderColor: isLight ? '#F0F0F0' : 'rgba(255,255,255,0.06)' }}
                    >
                      <td className="py-3 pl-1">
                        <button
                          type="button"
                          className="font-medium hover:underline cursor-pointer text-left"
                          style={{
                            color: isLight ? '#1E1E1E' : '#fff',
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                          }}
                          onClick={() => openMemberProfile(m.id)}
                        >
                          {m.nome}
                        </button>
                        <div className="mt-1.5 max-w-[180px]">
                          <BarraHorizontal valor={m.documentos} max={maxDocsMembro} color="#D4AF37" />
                        </div>
                      </td>
                      <td
                        className="py-3 text-right tabular-nums font-semibold"
                        style={{ color: '#D4AF37' }}
                      >
                        {m.documentos}
                      </td>
                      <td
                        className="py-3 text-right tabular-nums font-semibold"
                        style={{ color: '#22C55E' }}
                      >
                        {m.tarefasConcluidas || 0}
                      </td>
                      <td
                        className="py-3 text-right tabular-nums"
                        style={{ color: isLight ? '#4F4F4F' : '#bbb' }}
                      >
                        {m.clientes}
                      </td>
                      <td className="py-3 text-right tabular-nums" style={{ color: '#F59E0B' }}>
                        {formatarPct(m.taxaRetrabalhoPct ?? 0)}
                      </td>
                      <td
                        className="py-3 text-right tabular-nums pr-1"
                        style={{ color: isLight ? '#4F4F4F' : '#bbb' }}
                      >
                        {formatarHoras(m.permanenciaMediaHoras ?? 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </GlassCard>
      </motion.div>
    </PageContainer>
  )
}
