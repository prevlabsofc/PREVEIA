'use client'
import { showToast } from '@/lib/ui/toast'

import { useCallback, useEffect, useRef, useState } from 'react'
import { jsPDF } from 'jspdf'
import html2canvas from 'html2canvas'
import {
  Download,
  Loader2,
  X,
  FileText,
  CheckSquare,
  Circle,
  AlertCircle,
  TrendingUp,
  Users,
  Scale,
  Inbox,
  Clock,
} from 'lucide-react'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  Legend,
} from 'recharts'
import { RoleTag } from '@/components/institucional/RoleTag'
import { iniciaisNome } from '@/lib/nome-exibicao'

type Dados = {
  perfil: {
    lawyer_id: string
    name: string
    display_name: string | null
    nome_computado?: string | null
    selfie_url?: string | null
    logo_url?: string | null
    oab_number: string
    oab_uf: string
    oabs?: { numero: string; uf: string; principal?: boolean }[]
    role_nome?: string | null
    role_cor?: string | null
    joined_at?: string | null
    office_nome?: string | null
    team_name?: string | null
  }
  periodo: { de: string; ate: string; label: string }
  indicadores: {
    peticoesGeradas: number
    contratos: number
    tarefasConcluidas: number
    tarefasAbertas: number
    tarefasAtrasadas: number
    taxaConclusaoNoPrazo: number | null
    tempoMedioConclusao?: string | null
    tempoMedioConclusaoMs?: number | null
    clientesAtendidos: number
  }
  graficos: {
    producaoPorPeriodo?: { label: string; peticoes: number; tarefas: number }[]
    producaoSemana?: { label: string; peticoes: number; tarefas: number }[]
    peticoesPorTipo: { nome: string; qtd: number }[]
    tarefasPorTipo: { nome: string; qtd: number }[]
  }
  atividades: { em: string; texto: string; tipo?: string }[]
  escritorio: { nome?: string | null; logo_url?: string | null }
}

type Props = {
  open: boolean
  onClose: () => void
  lawyerId: string
  isLight: boolean
}

type Periodo = 'semana' | 'mes' | 'trimestre' | 'ano' | 'personalizado'

// Marple brand palette for charts
const DONUT_COLORS = ['#D4AF37', '#3B4A6B', '#B8941F', '#5B6B8A', '#8B6914', '#7A8FA8']

function EmptyState({ label, muted }: { label: string; muted: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-8 gap-2">
      <Inbox size={28} style={{ color: muted, opacity: 0.5 }} />
      <p className="text-xs" style={{ color: muted }}>
        {label}
      </p>
    </div>
  )
}

function ActivityIcon({ tipo, muted }: { tipo?: string; muted: string }) {
  if (tipo === 'peticao') return <FileText size={14} style={{ color: '#D4AF37', flexShrink: 0 }} />
  if (tipo === 'tarefa') return <CheckSquare size={14} style={{ color: '#3B82F6', flexShrink: 0 }} />
  if (tipo === 'contrato') return <Scale size={14} style={{ color: '#10B981', flexShrink: 0 }} />
  return <Circle size={14} style={{ color: muted, flexShrink: 0 }} />
}

function relativeDate(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 60) return `${mins}m atrás`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h atrás`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `${days}d atrás`
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

export function MembroApresentacaoView({ open, onClose, lawyerId, isLight }: Props) {
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [dados, setDados] = useState<Dados | null>(null)
  const [exportando, setExportando] = useState(false)
  const reportRef = useRef<HTMLDivElement>(null)

  // Theme tokens
  const bg = isLight ? '#F8F8F8' : '#0a0a0a'
  const bgCard = isLight ? '#FFFFFF' : '#111'
  const borderColor = isLight ? '#EDEDED' : 'rgba(255,255,255,0.08)'
  const title = isLight ? '#1E1E1E' : '#ffffff'
  const muted = isLight ? '#6B7280' : '#9ca3af'
  const tooltipBg = isLight ? '#fff' : '#1a1a1a'

  const carregar = useCallback(async () => {
    if (!open || !lawyerId) return
    setLoading(true)
    setErro(null)
    const qs = new URLSearchParams({ periodo })
    if (periodo === 'personalizado') {
      if (de) qs.set('de', de)
      if (ate) qs.set('ate', ate)
    }
    const res = await fetch(`/api/membros/${lawyerId}/apresentacao?${qs}`)
    const json = await res.json().catch(() => ({}))
    setLoading(false)
    if (!res.ok) {
      setErro(
        json.error === 'sem_permissao'
          ? 'Sem permissão para apresentar este perfil.'
          : json.error || 'Falha ao carregar',
      )
      setDados(null)
      return
    }
    setDados(json as Dados)
  }, [open, lawyerId, periodo, de, ate])

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  async function exportarPdf() {
    if (!reportRef.current || !dados) return
    setExportando(true)
    try {
      const canvas = await html2canvas(reportRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
      })
      const img = canvas.toDataURL('image/png')
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
      const pageW = pdf.internal.pageSize.getWidth()
      const pageH = pdf.internal.pageSize.getHeight()
      const ratio = Math.min(pageW / canvas.width, pageH / canvas.height)
      const w = canvas.width * ratio
      const h = canvas.height * ratio
      let y = 0
      let remaining = canvas.height
      const pageCanvasH = pageH / ratio
      while (remaining > 0) {
        const slice = document.createElement('canvas')
        slice.width = canvas.width
        slice.height = Math.min(pageCanvasH, remaining)
        const ctx = slice.getContext('2d')
        if (ctx) {
          ctx.drawImage(canvas, 0, y, canvas.width, slice.height, 0, 0, canvas.width, slice.height)
        }
        const sliceImg = slice.toDataURL('image/png')
        if (y > 0) pdf.addPage()
        pdf.addImage(sliceImg, 'PNG', 0, 0, w, (slice.height / canvas.height) * h)
        y += slice.height
        remaining -= slice.height
      }
      const nome = (dados.perfil.nome_computado || dados.perfil.display_name || dados.perfil.name || 'membro')
        .replace(/\s+/g, '-')
      pdf.save(`perfil-${nome}.pdf`)
    } catch (e) {
      console.error(e)
      showToast('Não foi possível exportar o PDF.')
    } finally {
      setExportando(false)
    }
  }

  if (!open) return null

  const nome =
    dados?.perfil.nome_computado ||
    dados?.perfil.display_name ||
    dados?.perfil.name ||
    '…'
  const foto = dados?.perfil.selfie_url || dados?.perfil.logo_url || null

  const producaoData =
    dados?.graficos.producaoPorPeriodo ||
    dados?.graficos.producaoSemana ||
    []

  const oabsExibir =
    dados?.perfil.oabs && dados.perfil.oabs.length > 0
      ? dados.perfil.oabs
      : dados?.perfil.oab_number
        ? [{ numero: dados.perfil.oab_number, uf: dados.perfil.oab_uf }]
        : []

  const kpis = dados
    ? [
        {
          label: 'Petições',
          value: dados.indicadores.peticoesGeradas,
          icon: <FileText size={16} />,
          accent: '#D4AF37',
        },
        {
          label: 'Contratos/Proc.',
          value: dados.indicadores.contratos,
          icon: <Scale size={16} />,
          accent: '#10B981',
        },
        {
          label: 'Tarefas concluídas',
          value: dados.indicadores.tarefasConcluidas,
          icon: <CheckSquare size={16} />,
          accent: '#3B82F6',
        },
        {
          label: 'Tarefas abertas',
          value: dados.indicadores.tarefasAbertas,
          icon: <Circle size={16} />,
          accent: muted,
        },
        {
          label: 'Atrasadas',
          value: dados.indicadores.tarefasAtrasadas,
          icon: <AlertCircle size={16} />,
          accent: dados.indicadores.tarefasAtrasadas > 0 ? '#EF4444' : muted,
        },
        {
          label: 'Conclusão no prazo',
          value:
            dados.indicadores.taxaConclusaoNoPrazo == null
              ? '—'
              : `${dados.indicadores.taxaConclusaoNoPrazo}%`,
          icon: <TrendingUp size={16} />,
          accent: '#10B981',
        },
        {
          label: 'Tempo médio',
          value: dados.indicadores.tempoMedioConclusao || '—',
          icon: <Clock size={16} />,
          accent: '#D4AF37',
        },
        {
          label: 'Clientes atendidos',
          value: dados.indicadores.clientesAtendidos,
          icon: <Users size={16} />,
          accent: '#8B5CF6',
        },
      ]
    : []

  const tooltipStyle = {
    background: tooltipBg,
    border: `1px solid ${borderColor}`,
    borderRadius: 8,
    fontSize: 12,
    color: title,
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col"
      style={{ background: bg }}
    >
      {/* ── HEADER ──────────────────────────────────────────────── */}
      <header
        className="flex flex-wrap items-center justify-between gap-3 px-4 md:px-6 py-3 shrink-0"
        style={{
          background: bgCard,
          borderBottom: `1px solid ${borderColor}`,
        }}
      >
        {/* LEFT: member info */}
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center font-bold text-sm shrink-0"
            style={{
              background: foto ? '#fff' : 'linear-gradient(135deg, #D4AF37, #B8941F)',
              color: '#000',
              border: foto ? `1px solid ${borderColor}` : 'none',
            }}
          >
            {foto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={foto} alt={nome} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              iniciaisNome(nome)
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-sm truncate" style={{ color: title }}>
                {loading && !dados ? '…' : nome}
              </span>
              {dados?.perfil.role_nome && (
                <RoleTag nome={dados.perfil.role_nome} cor={dados.perfil.role_cor} />
              )}
            </div>
            <div className="text-[10px] truncate" style={{ color: muted }}>
              {dados?.perfil.office_nome || dados?.escritorio.nome || ''}
              {oabsExibir.length > 0 && (
                <> · {oabsExibir.map((o) => `OAB/${o.uf} ${o.numero}`).join(', ')}</>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: period + export + close */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={periodo}
            onChange={(e) => setPeriodo(e.target.value as Periodo)}
            className="text-xs rounded-lg px-2 py-1.5"
            style={{
              background: isLight ? '#F8F8F8' : '#1a1a16',
              color: title,
              border: `1px solid ${borderColor}`,
            }}
          >
            <option value="semana">Semana</option>
            <option value="mes">Mês</option>
            <option value="trimestre">Trimestre</option>
            <option value="ano">Ano</option>
            <option value="personalizado">Personalizado</option>
          </select>
          {periodo === 'personalizado' && (
            <>
              <input
                type="date"
                value={de}
                onChange={(e) => setDe(e.target.value)}
                className="text-xs rounded-lg px-2 py-1.5"
                style={{ background: isLight ? '#F8F8F8' : '#1a1a16', color: title, border: `1px solid ${borderColor}` }}
              />
              <input
                type="date"
                value={ate}
                onChange={(e) => setAte(e.target.value)}
                className="text-xs rounded-lg px-2 py-1.5"
                style={{ background: isLight ? '#F8F8F8' : '#1a1a16', color: title, border: `1px solid ${borderColor}` }}
              />
            </>
          )}
          <button
            type="button"
            disabled={exportando || !dados}
            onClick={() => void exportarPdf()}
            className="btn-gold flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs"
          >
            {exportando ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            Exportar PDF
          </button>
          <button type="button" onClick={onClose} style={{ color: muted }} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>
      </header>

      {/* ── CONTENT ─────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        {loading && (
          <div className="flex justify-center py-20">
            <Loader2 className="animate-spin" size={28} color="#D4AF37" />
          </div>
        )}
        {erro && (
          <p className="text-sm text-center py-10" style={{ color: '#EF4444' }}>
            {erro}
          </p>
        )}
        {dados && !loading && (
          <div ref={reportRef} className="space-y-5" style={{ background: bg }}>
            {/* Period label */}
            <p className="text-xs" style={{ color: muted }}>
              Período: {dados.periodo.label} ·{' '}
              {new Date(dados.periodo.de).toLocaleDateString('pt-BR')} —{' '}
              {new Date(dados.periodo.ate).toLocaleDateString('pt-BR')}
            </p>

            {/* ── KPI CARDS ─────────────────────────────────── */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {kpis.map((kpi) => (
                <div
                  key={kpi.label}
                  className="p-3 rounded-2xl flex flex-col gap-1"
                  style={{ background: bgCard, border: `1px solid ${borderColor}` }}
                >
                  <div className="flex items-center gap-1.5" style={{ color: kpi.accent }}>
                    {kpi.icon}
                    <span className="text-[9px] font-bold uppercase tracking-wide truncate" style={{ color: muted }}>
                      {kpi.label}
                    </span>
                  </div>
                  <div className="text-2xl font-black leading-none" style={{ color: kpi.accent }}>
                    {kpi.value === 0 || kpi.value === '—' ? (
                      <span style={{ color: muted, fontSize: 20 }}>{kpi.value === 0 ? '—' : kpi.value}</span>
                    ) : (
                      kpi.value
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* ── AREA CHART: produção ao longo do tempo ──────── */}
            <div
              className="p-4 rounded-2xl"
              style={{ background: bgCard, border: `1px solid ${borderColor}` }}
            >
              <h3 className="text-xs font-bold mb-4" style={{ color: title }}>
                Produção ao longo do tempo
              </h3>
              {producaoData.length === 0 || producaoData.every((d) => d.peticoes === 0 && d.tarefas === 0) ? (
                <EmptyState label="Sem dados neste período" muted={muted} />
              ) : (
                <ResponsiveContainer width="100%" height={160}>
                  <AreaChart data={producaoData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gpet" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#D4AF37" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#D4AF37" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="gtaf" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3B4A6B" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#3B4A6B" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)'}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 9, fill: muted }}
                      tickLine={false}
                      axisLine={false}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      tick={{ fontSize: 9, fill: muted }}
                      tickLine={false}
                      axisLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend
                      iconSize={8}
                      wrapperStyle={{ fontSize: 10, color: muted }}
                      formatter={(v) => <span style={{ color: muted }}>{v}</span>}
                    />
                    <Area
                      type="monotone"
                      dataKey="peticoes"
                      name="Petições"
                      stroke="#D4AF37"
                      strokeWidth={2}
                      fill="url(#gpet)"
                      dot={false}
                      activeDot={{ r: 4, fill: '#D4AF37' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="tarefas"
                      name="Tarefas"
                      stroke="#3B4A6B"
                      strokeWidth={2}
                      fill="url(#gtaf)"
                      dot={false}
                      activeDot={{ r: 4, fill: '#3B4A6B' }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* ── GRID: Donut | Barras | Atividades ──────────── */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Donut — petições por tipo */}
              <div
                className="p-4 rounded-2xl"
                style={{ background: bgCard, border: `1px solid ${borderColor}` }}
              >
                <h3 className="text-xs font-bold mb-3" style={{ color: title }}>
                  Petições por tipo de benefício
                </h3>
                {dados.graficos.peticoesPorTipo.length === 0 ? (
                  <EmptyState label="Sem dados neste período" muted={muted} />
                ) : (
                  <>
                    <ResponsiveContainer width="100%" height={170}>
                      <PieChart>
                        <Pie
                          data={dados.graficos.peticoesPorTipo}
                          dataKey="qtd"
                          nameKey="nome"
                          cx="50%"
                          cy="50%"
                          innerRadius={45}
                          outerRadius={72}
                          paddingAngle={2}
                          strokeWidth={0}
                        >
                          {dados.graficos.peticoesPorTipo.map((_, i) => (
                            <Cell
                              key={i}
                              fill={DONUT_COLORS[i % DONUT_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={tooltipStyle}
                          formatter={(v: number, n: string) => [
                            `${v} (${Math.round((v / dados.indicadores.peticoesGeradas) * 100)}%)`,
                            n,
                          ]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    {/* Legend */}
                    <ul className="mt-1 space-y-1">
                      {dados.graficos.peticoesPorTipo.slice(0, 5).map((p, i) => (
                        <li key={p.nome} className="flex items-center gap-2 text-[10px]">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ background: DONUT_COLORS[i % DONUT_COLORS.length] }}
                          />
                          <span className="truncate flex-1" style={{ color: muted }}>{p.nome}</span>
                          <span className="font-bold" style={{ color: title }}>{p.qtd}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>

              {/* Barras horizontais — tarefas por tipo */}
              <div
                className="p-4 rounded-2xl"
                style={{ background: bgCard, border: `1px solid ${borderColor}` }}
              >
                <h3 className="text-xs font-bold mb-3" style={{ color: title }}>
                  Tarefas por tipo
                </h3>
                {dados.graficos.tarefasPorTipo.length === 0 ? (
                  <EmptyState label="Sem dados neste período" muted={muted} />
                ) : (
                  <ResponsiveContainer
                    width="100%"
                    height={Math.max(100, dados.graficos.tarefasPorTipo.length * 32)}
                  >
                    <BarChart
                      layout="vertical"
                      data={dados.graficos.tarefasPorTipo}
                      margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
                    >
                      <XAxis
                        type="number"
                        tick={{ fontSize: 9, fill: muted }}
                        tickLine={false}
                        axisLine={false}
                        allowDecimals={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="nome"
                        tick={{ fontSize: 9, fill: muted }}
                        tickLine={false}
                        axisLine={false}
                        width={80}
                      />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar dataKey="qtd" name="Tarefas" fill="#3B4A6B" radius={4}>
                        {dados.graficos.tarefasPorTipo.map((_, i) => (
                          <Cell key={i} fill={DONUT_COLORS[(i + 2) % DONUT_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>

              {/* Últimas atividades */}
              <div
                className="p-4 rounded-2xl"
                style={{ background: bgCard, border: `1px solid ${borderColor}` }}
              >
                <h3 className="text-xs font-bold mb-3" style={{ color: title }}>
                  Últimas atividades
                </h3>
                {dados.atividades.length === 0 ? (
                  <EmptyState label="Sem dados neste período" muted={muted} />
                ) : (
                  <ul className="space-y-2.5 max-h-56 overflow-y-auto">
                    {dados.atividades.map((a, i) => (
                      <li
                        key={`${a.em}-${i}`}
                        className="flex items-start gap-2.5 text-xs"
                      >
                        <ActivityIcon tipo={a.tipo} muted={muted} />
                        <span className="flex-1 leading-snug" style={{ color: title }}>
                          {a.texto}
                        </span>
                        <span className="shrink-0 tabular-nums text-[9px]" style={{ color: muted }}>
                          {relativeDate(a.em)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* ── PDF FOOTER (escritório) ──────────────────────── */}
            {dados.escritorio.logo_url && (
              <div
                className="flex items-center justify-between pt-4"
                style={{ borderTop: `1px solid ${borderColor}` }}
              >
                <p className="text-[10px]" style={{ color: muted }}>
                  {dados.escritorio.nome || ''}
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={dados.escritorio.logo_url}
                  alt={dados.escritorio.nome || 'Escritório'}
                  className="h-8 object-contain opacity-70"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
