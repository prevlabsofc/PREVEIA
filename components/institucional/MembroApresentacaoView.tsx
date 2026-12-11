'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { jsPDF } from 'jspdf'
import html2canvas from 'html2canvas'
import {
  Download,
  Loader2,
  Presentation,
  X,
} from 'lucide-react'
import { RoleTag } from '@/components/institucional/RoleTag'
import { iniciaisNome, nomeExibicao } from '@/lib/nome-exibicao'

type Dados = {
  perfil: {
    lawyer_id: string
    name: string
    display_name: string | null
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
    clientesAtendidos: number
  }
  graficos: {
    producaoSemana: { label: string; peticoes: number; tarefas: number }[]
    peticoesPorTipo: { nome: string; qtd: number }[]
    tarefasPorTipo: { nome: string; qtd: number }[]
  }
  atividades: { em: string; texto: string }[]
  escritorio: { nome?: string | null; logo_url?: string | null }
}

type Props = {
  open: boolean
  onClose: () => void
  lawyerId: string
  isLight: boolean
}

function BarChart({
  items,
  isLight,
  valueKey,
}: {
  items: { label: string; a: number; b?: number }[]
  isLight: boolean
  valueKey?: 'a' | 'both'
}) {
  const max = Math.max(1, ...items.flatMap((i) => [i.a, i.b || 0]))
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  return (
    <div className="space-y-2">
      {items.map((i) => (
        <div key={i.label}>
          <div className="flex justify-between text-[10px] mb-0.5" style={{ color: muted }}>
            <span>{i.label}</span>
            <span>
              {i.a}
              {valueKey === 'both' && i.b != null ? ` / ${i.b}` : ''}
            </span>
          </div>
          <div
            className="h-2 rounded-full overflow-hidden flex"
            style={{ background: isLight ? '#EDEDED' : 'rgba(255,255,255,0.08)' }}
          >
            <div
              className="h-full"
              style={{ width: `${(i.a / max) * 100}%`, background: '#D4AF37' }}
            />
            {i.b != null && (
              <div
                className="h-full"
                style={{ width: `${(i.b / max) * 100}%`, background: '#3B82F6' }}
              />
            )}
          </div>
        </div>
      ))}
      {items.length === 0 && (
        <p className="text-xs" style={{ color: muted }}>
          Sem dados no período
        </p>
      )}
    </div>
  )
}

export function MembroApresentacaoView({ open, onClose, lawyerId, isLight }: Props) {
  const [periodo, setPeriodo] = useState<'mes' | 'trimestre' | 'ano' | 'personalizado'>('mes')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [dados, setDados] = useState<Dados | null>(null)
  const [exportando, setExportando] = useState(false)
  const reportRef = useRef<HTMLDivElement>(null)

  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const cardBg = isLight ? '#F8F8F8' : 'rgba(255,255,255,0.03)'
  const border = isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.08)'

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
          : json.error || 'Falha ao carregar'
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
        backgroundColor: isLight ? '#ffffff' : '#121212',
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
          ctx.drawImage(
            canvas,
            0,
            y,
            canvas.width,
            slice.height,
            0,
            0,
            canvas.width,
            slice.height
          )
        }
        const sliceImg = slice.toDataURL('image/png')
        if (y > 0) pdf.addPage()
        pdf.addImage(sliceImg, 'PNG', 0, 0, w, (slice.height / canvas.height) * h)
        y += slice.height
        remaining -= slice.height
      }
      const nome = nomeExibicao({
        display_name: dados.perfil.display_name,
        name: dados.perfil.name,
      }).replace(/\s+/g, '-')
      pdf.save(`perfil-${nome}.pdf`)
    } catch (e) {
      console.error(e)
      alert('Não foi possível exportar o PDF.')
    } finally {
      setExportando(false)
    }
  }

  if (!open) return null

  const nome = dados
    ? nomeExibicao({
        display_name: dados.perfil.display_name,
        name: dados.perfil.name,
        office_name: dados.perfil.office_nome,
      })
    : '…'
  // Preferir logo/foto pública — nunca selfie/KYC nesta visão
  const foto = dados?.perfil.logo_url || null

  return (
    <div className="fixed inset-0 z-[60] flex flex-col" style={{ background: isLight ? '#F8F8F8' : '#0a0a0a' }}>
      <header
        className="flex flex-wrap items-center justify-between gap-3 px-4 md:px-6 py-3 shrink-0"
        style={{
          background: isLight ? '#fff' : '#121212',
          borderBottom: border,
        }}
      >
        <div className="flex items-center gap-2">
          <Presentation size={16} color="#D4AF37" />
          <span className="font-bold text-sm" style={{ color: title }}>
            Apresentar perfil
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={periodo}
            onChange={(e) =>
              setPeriodo(e.target.value as typeof periodo)
            }
            className="text-xs rounded-lg px-2 py-1.5"
            style={{
              background: isLight ? '#F8F8F8' : '#1a1a16',
              color: title,
              border,
            }}
          >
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
                style={{ background: isLight ? '#F8F8F8' : '#1a1a16', color: title, border }}
              />
              <input
                type="date"
                value={ate}
                onChange={(e) => setAte(e.target.value)}
                className="text-xs rounded-lg px-2 py-1.5"
                style={{ background: isLight ? '#F8F8F8' : '#1a1a16', color: title, border }}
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

      <div className="flex-1 overflow-y-auto p-4 md:p-8">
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
          <div
            ref={reportRef}
            className="max-w-4xl mx-auto space-y-6 p-4 md:p-6 rounded-2xl"
            style={{ background: isLight ? '#fff' : '#121212' }}
          >
            {/* Cabeçalho com branding */}
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4" style={{ borderBottom: border }}>
              <div className="flex items-center gap-4">
                <div
                  className="w-20 h-20 rounded-2xl overflow-hidden flex items-center justify-center font-bold text-xl shrink-0"
                  style={{
                    background: foto ? '#fff' : 'linear-gradient(135deg, #D4AF37, #B8941F)',
                    color: '#000',
                  }}
                >
                  {foto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={foto} alt={nome} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    iniciaisNome(nome)
                  )}
                </div>
                <div>
                  <h1 className="text-2xl font-black" style={{ color: title }}>
                    {nome}
                  </h1>
                  <div className="mt-1">
                    <RoleTag nome={dados.perfil.role_nome} cor={dados.perfil.role_cor} />
                  </div>
                  <p className="text-xs mt-2" style={{ color: muted }}>
                    {dados.perfil.office_nome || dados.escritorio.nome || '—'}
                    {dados.perfil.team_name ? ` · ${dados.perfil.team_name}` : ''}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: muted }}>
                    Entrada:{' '}
                    {dados.perfil.joined_at
                      ? new Date(dados.perfil.joined_at).toLocaleDateString('pt-BR')
                      : '—'}
                    {(dados.perfil.oabs?.length || dados.perfil.oab_number) && (
                      <>
                        {' · '}
                        {(dados.perfil.oabs && dados.perfil.oabs.length > 0
                          ? dados.perfil.oabs
                          : [{ numero: dados.perfil.oab_number, uf: dados.perfil.oab_uf }]
                        )
                          .map((o) => `OAB/${o.uf} ${o.numero}`)
                          .join(', ')}
                      </>
                    )}
                  </p>
                </div>
              </div>
              {dados.escritorio.logo_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={dados.escritorio.logo_url}
                  alt={dados.escritorio.nome || 'Escritório'}
                  className="h-12 object-contain"
                />
              )}
            </div>

            <p className="text-xs" style={{ color: muted }}>
              Período: {dados.periodo.label} ·{' '}
              {new Date(dados.periodo.de).toLocaleDateString('pt-BR')} —{' '}
              {new Date(dados.periodo.ate).toLocaleDateString('pt-BR')}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {[
                { label: 'Petições geradas', value: dados.indicadores.peticoesGeradas },
                { label: 'Contratos/procurações', value: dados.indicadores.contratos },
                { label: 'Tarefas concluídas', value: dados.indicadores.tarefasConcluidas },
                { label: 'Tarefas abertas', value: dados.indicadores.tarefasAbertas },
                { label: 'Tarefas atrasadas', value: dados.indicadores.tarefasAtrasadas },
                {
                  label: 'Conclusão no prazo',
                  value:
                    dados.indicadores.taxaConclusaoNoPrazo == null
                      ? '—'
                      : `${dados.indicadores.taxaConclusaoNoPrazo}%`,
                },
                { label: 'Clientes atendidos', value: dados.indicadores.clientesAtendidos },
              ].map((s) => (
                <div key={s.label} className="p-3 rounded-xl text-center" style={{ background: cardBg, border }}>
                  <div className="text-xl font-bold" style={{ color: '#D4AF37' }}>
                    {s.value}
                  </div>
                  <div className="text-[10px] mt-0.5" style={{ color: muted }}>
                    {s.label}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl" style={{ background: cardBg, border }}>
                <h3 className="text-xs font-bold mb-3" style={{ color: title }}>
                  Produção por semana
                </h3>
                <p className="text-[10px] mb-2" style={{ color: muted }}>
                  Ouro = petições · Azul = tarefas
                </p>
                <BarChart
                  isLight={isLight}
                  valueKey="both"
                  items={dados.graficos.producaoSemana.map((p) => ({
                    label: p.label,
                    a: p.peticoes,
                    b: p.tarefas,
                  }))}
                />
              </div>
              <div className="p-4 rounded-xl" style={{ background: cardBg, border }}>
                <h3 className="text-xs font-bold mb-3" style={{ color: title }}>
                  Petições por tipo
                </h3>
                <BarChart
                  isLight={isLight}
                  items={dados.graficos.peticoesPorTipo.map((p) => ({
                    label: p.nome,
                    a: p.qtd,
                  }))}
                />
              </div>
              <div className="p-4 rounded-xl" style={{ background: cardBg, border }}>
                <h3 className="text-xs font-bold mb-3" style={{ color: title }}>
                  Tarefas por tipo
                </h3>
                <BarChart
                  isLight={isLight}
                  items={dados.graficos.tarefasPorTipo.map((p) => ({
                    label: p.nome,
                    a: p.qtd,
                  }))}
                />
              </div>
            </div>

            <div className="p-4 rounded-xl" style={{ background: cardBg, border }}>
              <h3 className="text-xs font-bold mb-3" style={{ color: title }}>
                Últimas atividades
              </h3>
              <ul className="space-y-2">
                {dados.atividades.map((a, i) => (
                  <li key={`${a.em}-${i}`} className="flex gap-3 text-xs">
                    <span className="shrink-0 tabular-nums" style={{ color: muted }}>
                      {new Date(a.em).toLocaleDateString('pt-BR')}
                    </span>
                    <span style={{ color: title }}>{a.texto}</span>
                  </li>
                ))}
                {dados.atividades.length === 0 && (
                  <li className="text-xs" style={{ color: muted }}>
                    Nenhuma atividade no período
                  </li>
                )}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
