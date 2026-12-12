'use client'
import { showToast } from '@/lib/ui/toast'
import { LargeModal } from '@/components/ui/LargeModal'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { motion } from 'framer-motion'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  Paperclip,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { GlassCard } from '@/components/GlassCard'
import { PageContainer } from '@/components/layout/PageContainer'
import { CadastroIncompletoCard } from '@/components/cadastro/CadastroIncompletoCard'
import { useCadastroIncompleto } from '@/components/cadastro/CadastroIncompletoProvider'
import { useOfficeScopeOptional } from '@/components/office/OfficeProvider'
import { StatCard } from '@/components/dashboard/StatCard'
import {
  FINANCE_ETAPA_LABEL,
  FINANCE_ORIGEM_LABEL,
  FINANCE_STATUS_COLOR,
  FINANCE_STATUS_LABEL,
  FORMAS_PAGAMENTO,
  calcularExito,
  calcularResumo,
  exportarFinanceiroExcel,
  exportarFinanceiroPDF,
  filtrarLancamentos,
  formatarBRL,
  formatarDataBR,
  type FinanceCategoria,
  type FinanceFiltros,
  type FinanceLancamento,
  type FinanceOrigem,
  type FinanceStatus,
  type FinanceTipo,
} from '@/lib/financeiro'
import { digitosParaCentavos, formatarCentavosBRL, centavosParaReais } from '@/lib/formatar-moeda'
import { carregarMembrosEscritorio } from '@/lib/equipe'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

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

type MembroOpt = { id: string; name: string | null }
type ClienteOpt = { id: string; name: string | null }
type FeeFinal = {
  client_id: string
  tipo: 'percentual' | 'fixo' | null
  valor: number | null
  descricao: string | null
}

type Props = {
  officeId: string | null
}

type FormManual = {
  tipo: FinanceTipo
  descricao: string
  valorTexto: string
  valor: number | null
  status: FinanceStatus
  vencimento: string
  forma_pagamento: string
  client_id: string
  lawyer_id: string
  categoria_id: string
  origem: FinanceOrigem
}

const FORM_VAZIO: FormManual = {
  tipo: 'entrada',
  descricao: '',
  valorTexto: '',
  valor: null,
  status: 'a_receber',
  vencimento: '',
  forma_pagamento: 'PIX',
  client_id: '',
  lawyer_id: '',
  categoria_id: '',
  origem: 'manual',
}

export function FinanceiroDashboard({ officeId }: Props) {
  const isLight = useIsLight()
  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#6B6B6B' : '#888'
  const {
    progresso: progressoCadastro,
    atuarSemEscritorio,
    podeAtuarSemEscritorio,
    refresh: refreshCadastro,
  } = useCadastroIncompleto()
  const officeScope = useOfficeScopeOptional()
  const inputStyle = {
    height: 40,
    background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.04)',
    border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.08)',
    color: title,
  } as const

  const [loading, setLoading] = useState(true)
  const [aviso, setAviso] = useState<string | null>(null)
  const [lancamentos, setLancamentos] = useState<FinanceLancamento[]>([])
  const [categorias, setCategorias] = useState<FinanceCategoria[]>([])
  const [membros, setMembros] = useState<MembroOpt[]>([])
  const [clientes, setClientes] = useState<ClienteOpt[]>([])
  const [feesFinais, setFeesFinais] = useState<Record<string, FeeFinal>>({})
  const [meId, setMeId] = useState<string | null>(null)
  const [resolvedOfficeId, setResolvedOfficeId] = useState<string | null>(officeId)

  const [filtros, setFiltros] = useState<FinanceFiltros>({
    status: '',
    tipo: '',
    origem: '',
    lawyerId: '',
    clientId: '',
    periodoInicio: '',
    periodoFim: '',
    busca: '',
  })
  const [showFiltros, setShowFiltros] = useState(false)
  const [showManual, setShowManual] = useState(false)
  const [showExito, setShowExito] = useState(false)
  const [form, setForm] = useState<FormManual>(FORM_VAZIO)
  const [saving, setSaving] = useState(false)
  const [arquivo, setArquivo] = useState<File | null>(null)

  const [exitoClientId, setExitoClientId] = useState('')
  const [exitoAtrasadosTexto, setExitoAtrasadosTexto] = useState('')
  const [exitoAtrasados, setExitoAtrasados] = useState<number | null>(null)
  const [exitoVencimento, setExitoVencimento] = useState('')
  const [exitoForma, setExitoForma] = useState('PIX')

  const filtrados = useMemo(
    () => filtrarLancamentos(lancamentos, filtros),
    [lancamentos, filtros]
  )
  const resumo = useMemo(() => calcularResumo(filtrados), [filtrados])

  const feeExito = exitoClientId ? feesFinais[exitoClientId] : null
  const valorExitoPreview = useMemo(() => {
    if (!feeExito || exitoAtrasados == null) return 0
    if (feeExito.tipo === 'percentual') {
      return calcularExito(exitoAtrasados, feeExito.valor)
    }
    return calcularExito(exitoAtrasados, null, feeExito.valor)
  }, [feeExito, exitoAtrasados])

  const carregar = useCallback(async () => {
    setLoading(true)
    setAviso(null)
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        setAviso('Sessão expirada.')
        setLancamentos([])
        return
      }
      setMeId(user.id)

      const { data: me } = await supabase
        .from('lawyers')
        .select('id, office_id, name')
        .eq('id', user.id)
        .maybeSingle()

      const oid = officeId || (me?.office_id as string | null)
      setResolvedOfficeId(oid)
      if (!oid) {
        setAviso(null)
        setLancamentos([])
        return
      }

      // Sync honorários fixos + status atrasado + avisos
      await supabase.rpc('finance_sync_honorarios_contrato', {
        p_office_id: oid,
        p_client_id: null,
      })
      await supabase.rpc('finance_notify_vencimentos', { p_office_id: oid })

      const team = await carregarMembrosEscritorio(supabase, user.id, [oid])
      const memberIds = team.map((m) => m.id)
      setMembros(team.map((m) => ({ id: m.id, name: m.name })))

      const [catsRes, lancRes, clientsRes] = await Promise.all([
        supabase
          .from('finance_categories')
          .select('*')
          .eq('office_id', oid)
          .order('nome'),
        supabase
          .from('finance_lancamentos')
          .select('*')
          .eq('office_id', oid)
          .order('created_at', { ascending: false })
          .limit(2000),
        memberIds.length
          ? supabase
              .from('clients')
              .select('id, name, lawyer_id, assigned_lawyer_id')
              .in('lawyer_id', memberIds)
              .order('name')
              .limit(2000)
          : Promise.resolve({ data: [] as any[], error: null }),
      ])

      const clientIds = ((((clientsRes as any).data || []) as { id: string }[]) || []).map(
        (c) => c.id
      )
      const feesRes =
        clientIds.length > 0
          ? await supabase
              .from('contract_fees')
              .select('id, client_id, etapa, tipo, valor, descricao')
              .eq('etapa', 'final')
              .is('contract_id', null)
              .in('client_id', clientIds)
          : { data: [] as any[], error: null }

      if (catsRes.error) console.warn('[financeiro] categorias:', catsRes.error.message)
      if (lancRes.error) {
        console.error('[financeiro] lançamentos:', lancRes.error.message)
        setAviso(
          lancRes.error.message.includes('finance_lancamentos')
            ? 'Tabelas financeiras ainda não aplicadas no Supabase. Rode a migration 20261220_financeiro_modulo.sql.'
            : lancRes.error.message
        )
      }

      const cats = (catsRes.data || []) as FinanceCategoria[]
      setCategorias(cats)

      const clients = ((clientsRes as any).data || []) as {
        id: string
        name: string | null
      }[]
      setClientes(clients.map((c) => ({ id: c.id, name: c.name })))
      const clientMap = new Map(clients.map((c) => [c.id, c.name]))
      const lawyerMap = new Map(team.map((m) => [m.id, m.name]))
      const catMap = new Map(cats.map((c) => [c.id, c.nome]))

      const rows = ((lancRes.data || []) as FinanceLancamento[]).map((l) => ({
        ...l,
        valor: Number(l.valor) || 0,
        client_name: l.client_id ? clientMap.get(l.client_id) || null : null,
        lawyer_name: l.lawyer_id ? lawyerMap.get(l.lawyer_id) || null : null,
        categoria_nome: l.categoria_id ? catMap.get(l.categoria_id) || null : null,
      }))
      setLancamentos(rows)

      const feeMap: Record<string, FeeFinal> = {}
      for (const f of ((feesRes as any).data || []) as any[]) {
        feeMap[f.client_id] = {
          client_id: f.client_id,
          tipo: f.tipo,
          valor: f.valor != null ? Number(f.valor) : null,
          descricao: f.descricao,
        }
      }
      setFeesFinais(feeMap)
    } catch (err: any) {
      console.error('[financeiro]', err)
      setAviso(err?.message || 'Falha ao carregar financeiro.')
    } finally {
      setLoading(false)
    }
  }, [officeId])

  useEffect(() => {
    void carregar()
  }, [carregar])

  async function uploadComprovante(lancamentoId: string, file: File) {
    if (!resolvedOfficeId) return null
    const ext = file.name.split('.').pop() || 'bin'
    const path = `${resolvedOfficeId}/${lancamentoId}/${Date.now()}.${ext}`
    const { error } = await supabase.storage
      .from('finance-comprovantes')
      .upload(path, file, { upsert: true, contentType: file.type })
    if (error) throw error
    return { path, nome: file.name }
  }

  async function salvarManual() {
    if (!resolvedOfficeId || !meId) return
    if (form.valor == null || form.valor <= 0) {
      showToast('Informe um valor válido.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        office_id: resolvedOfficeId,
        client_id: form.client_id || null,
        lawyer_id: form.lawyer_id || meId,
        created_by: meId,
        tipo: form.tipo,
        origem: form.origem === 'manual' ? 'manual' : form.origem,
        descricao: form.descricao.trim() || (form.tipo === 'entrada' ? 'Entrada' : 'Saída'),
        valor: form.valor,
        status: form.tipo === 'saida' && form.status === 'a_receber' ? 'pago' : form.status,
        vencimento: form.vencimento || null,
        pago_em:
          form.status === 'pago' || form.tipo === 'saida' ? new Date().toISOString() : null,
        forma_pagamento: form.forma_pagamento || null,
        categoria_id: form.categoria_id || null,
      }

      const { data, error } = await supabase
        .from('finance_lancamentos')
        .insert(payload)
        .select('id')
        .single()
      if (error) throw error

      if (arquivo && data?.id) {
        const up = await uploadComprovante(data.id, arquivo)
        if (up) {
          await supabase
            .from('finance_lancamentos')
            .update({ comprovante_path: up.path, comprovante_nome: up.nome })
            .eq('id', data.id)
        }
      }

      setShowManual(false)
      setForm(FORM_VAZIO)
      setArquivo(null)
      await carregar()
    } catch (err: any) {
      showToast(err?.message || 'Não foi possível salvar.')
    } finally {
      setSaving(false)
    }
  }

  async function marcarPago(id: string) {
    const forma = window.prompt('Forma de pagamento (PIX, Boleto…):', 'PIX')
    if (forma === null) return
    const { error } = await supabase
      .from('finance_lancamentos')
      .update({
        status: 'pago',
        pago_em: new Date().toISOString(),
        forma_pagamento: forma || null,
      })
      .eq('id', id)
    if (error) showToast(error.message)
    else await carregar()
  }

  async function excluirLancamento(id: string) {
    if (!confirm('Excluir este lançamento?')) return
    const { error } = await supabase.from('finance_lancamentos').delete().eq('id', id)
    if (error) showToast(error.message)
    else await carregar()
  }

  async function anexarComprovante(id: string, file: File) {
    try {
      const up = await uploadComprovante(id, file)
      if (!up) return
      const { error } = await supabase
        .from('finance_lancamentos')
        .update({ comprovante_path: up.path, comprovante_nome: up.nome })
        .eq('id', id)
      if (error) throw error
      await carregar()
    } catch (err: any) {
      showToast(err?.message || 'Falha no anexo.')
    }
  }

  async function abrirComprovante(path: string) {
    const { data, error } = await supabase.storage
      .from('finance-comprovantes')
      .createSignedUrl(path, 120)
    if (error || !data?.signedUrl) {
      showToast(error?.message || 'Não foi possível abrir o comprovante.')
      return
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
  }

  async function lancarExito() {
    if (!exitoClientId || exitoAtrasados == null) {
      showToast('Selecione o cliente e informe o valor dos atrasados.')
      return
    }
    setSaving(true)
    try {
      const { error } = await supabase.rpc('finance_lancar_exito', {
        p_client_id: exitoClientId,
        p_valor_atrasados: exitoAtrasados,
        p_vencimento: exitoVencimento || null,
        p_forma_pagamento: exitoForma || null,
      })
      if (error) throw error
      setShowExito(false)
      setExitoClientId('')
      setExitoAtrasadosTexto('')
      setExitoAtrasados(null)
      setExitoVencimento('')
      await carregar()
    } catch (err: any) {
      showToast(err?.message || 'Não foi possível lançar o êxito.')
    } finally {
      setSaving(false)
    }
  }

  const clientesComFeeFinal = useMemo(
    () => clientes.filter((c) => feesFinais[c.id]),
    [clientes, feesFinais]
  )

  if (!loading && !resolvedOfficeId) {
    const progresso =
      progressoCadastro || {
        percent: 0,
        completo: false,
        pendentes: [
          {
            id: 'nome_escritorio',
            label: 'Nome do escritório/sociedade',
            href: '/institucional?tab=escritorio&campo=nome',
          },
        ],
      }
    return (
      <PageContainer
        title={
          <>
            <span className="text-gradient-gold">Financeiro</span>
          </>
        }
      >
        <div className="flex items-center justify-center px-4 py-16">
          <CadastroIncompletoCard
            progresso={progresso}
            nomeArea="Financeiro"
            isLight={isLight}
            onAtuarSemEscritorio={
              podeAtuarSemEscritorio
                ? async () => {
                    const ok = await atuarSemEscritorio()
                    if (ok) {
                      await officeScope?.refreshOffices()
                      await refreshCadastro()
                      await carregar()
                    }
                  }
                : undefined
            }
          />
        </div>
      </PageContainer>
    )
  }

  return (
    <PageContainer
      title={
        <>
          <span className="text-gradient-gold">Financeiro</span>
        </>
      }
      subtitle="Honorários, lançamentos e previsão de recebimentos do escritório."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void carregar()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold"
            style={{
              background: isLight ? '#fff' : 'rgba(255,255,255,0.04)',
              border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.08)',
              color: title,
            }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Atualizar
          </button>
          <button
            type="button"
            onClick={() => setShowFiltros((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold"
            style={{
              background: isLight ? '#fff' : 'rgba(255,255,255,0.04)',
              border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.08)',
              color: title,
            }}
          >
            <Filter size={14} /> Filtros
          </button>
          <button
            type="button"
            onClick={() => exportarFinanceiroExcel(filtrados)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold"
            style={{
              background: 'rgba(34,197,94,0.12)',
              border: '1px solid rgba(34,197,94,0.3)',
              color: '#22C55E',
            }}
          >
            <FileSpreadsheet size={14} /> Excel
          </button>
          <button
            type="button"
            onClick={() => exportarFinanceiroPDF(filtrados)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold"
            style={{
              background: 'rgba(59,130,246,0.12)',
              border: '1px solid rgba(59,130,246,0.3)',
              color: '#3B82F6',
            }}
          >
            <Download size={14} /> PDF
          </button>
          <button
            type="button"
            onClick={() => setShowExito(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold"
            style={{
              background: 'rgba(212,175,55,0.12)',
              border: '1px solid rgba(212,175,55,0.35)',
              color: '#D4AF37',
            }}
          >
            <TrendingUp size={14} /> Lançar êxito
          </button>
          <button
            type="button"
            onClick={() => {
              setForm({ ...FORM_VAZIO, lawyer_id: meId || '' })
              setShowManual(true)
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold"
            style={{ background: 'linear-gradient(135deg,#D4AF37,#B8941F)', color: '#000' }}
          >
            <Plus size={14} /> Novo lançamento
          </button>
        </div>
      }
    >
      {aviso && (
        <div
          className="mb-4 px-4 py-3 rounded-xl text-sm"
          style={{
            background: 'rgba(239,68,68,0.1)',
            border: '1px solid rgba(239,68,68,0.3)',
            color: '#FCA5A5',
          }}
        >
          {aviso}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 mb-5">
        <StatCard
          icon={Wallet}
          label="A receber"
          value={formatarBRL(resumo.aReceber)}
          detail="Honorários em aberto"
          index={0}
        />
        <StatCard
          icon={CheckCircle2}
          label="Recebidos no mês"
          value={formatarBRL(resumo.recebidosMes)}
          detail="Entradas pagas"
          index={1}
        />
        <StatCard
          icon={AlertTriangle}
          label="Em atraso"
          value={formatarBRL(resumo.emAtraso)}
          detailColor="#EF4444"
          detail="Vencidos sem pagamento"
          index={2}
        />
        <StatCard
          icon={FileText}
          label="Saídas no mês"
          value={formatarBRL(resumo.saidasMes)}
          detail="Despesas lançadas"
          index={3}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-5">
        <GlassCard intensity={0.3} style={{ padding: 20 }} className="xl:col-span-2">
          <h2 className="text-sm font-bold mb-1" style={{ color: title }}>
            Previsão — próximos 3 meses
          </h2>
          <p className="text-[11px] mb-4" style={{ color: muted }}>
            Previsto (a receber/atrasado) vs. já recebido no período.
          </p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={resumo.previsao3Meses}>
                <CartesianGrid strokeDasharray="3 3" stroke={isLight ? '#E5E5E5' : '#222'} />
                <XAxis dataKey="label" tick={{ fill: muted, fontSize: 11 }} />
                <YAxis
                  tick={{ fill: muted, fontSize: 11 }}
                  tickFormatter={(v) =>
                    v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)
                  }
                />
                <Tooltip
                  formatter={(v: number) => formatarBRL(v)}
                  contentStyle={{
                    background: isLight ? '#fff' : '#141410',
                    border: '1px solid rgba(212,175,55,0.25)',
                    borderRadius: 12,
                  }}
                />
                <Legend />
                <Bar dataKey="previsto" name="Previsto" fill="#D4AF37" radius={[6, 6, 0, 0]} />
                <Bar dataKey="recebido" name="Recebido" fill="#22C55E" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        <GlassCard intensity={0.3} style={{ padding: 20 }}>
          <h2 className="text-sm font-bold mb-1" style={{ color: title }}>
            Por contrato / cliente
          </h2>
          <p className="text-[11px] mb-4" style={{ color: muted }}>
            Honorários iniciais, intermediários e finais.
          </p>
          <div className="space-y-2 max-h-56 overflow-auto pr-1">
            {filtrados
              .filter((l) => l.origem === 'honorario' || l.origem === 'exito')
              .slice(0, 12)
              .map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs"
                  style={{
                    background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.03)',
                    border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.05)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate" style={{ color: title }}>
                      {l.client_name || 'Cliente'}
                    </div>
                    <div style={{ color: muted }}>
                      {l.etapa ? FINANCE_ETAPA_LABEL[l.etapa] : FINANCE_ORIGEM_LABEL[l.origem]}
                      {' · '}
                      {formatarDataBR(l.vencimento)}
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className="font-bold" style={{ color: title }}>
                      {formatarBRL(l.valor)}
                    </div>
                    <div style={{ color: FINANCE_STATUS_COLOR[l.status] }}>
                      {FINANCE_STATUS_LABEL[l.status]}
                    </div>
                  </div>
                </div>
              ))}
            {filtrados.filter((l) => l.origem === 'honorario' || l.origem === 'exito').length ===
              0 && (
              <div className="py-4 text-center space-y-3">
                <p className="text-xs leading-relaxed" style={{ color: muted }}>
                  Os honorários aparecem aqui quando você gera um contrato com valor de honorários
                </p>
                <a
                  href="/contratos"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold"
                  style={{
                    background: 'linear-gradient(135deg,#D4AF37,#B8941F)',
                    color: '#000',
                  }}
                >
                  Gerar contrato
                </a>
              </div>
            )}
          </div>
        </GlassCard>
      </div>

      {showFiltros && (
        <GlassCard intensity={0.25} style={{ padding: 16, marginBottom: 16 }}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                PERÍODO DE
              </label>
              <input
                type="date"
                className="w-full px-3 rounded-xl text-sm outline-none"
                style={inputStyle}
                value={filtros.periodoInicio || ''}
                onChange={(e) => setFiltros((f) => ({ ...f, periodoInicio: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                PERÍODO ATÉ
              </label>
              <input
                type="date"
                className="w-full px-3 rounded-xl text-sm outline-none"
                style={inputStyle}
                value={filtros.periodoFim || ''}
                onChange={(e) => setFiltros((f) => ({ ...f, periodoFim: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                ADVOGADO
              </label>
              <select
                className="w-full px-3 rounded-xl text-sm outline-none"
                style={inputStyle}
                value={filtros.lawyerId || ''}
                onChange={(e) => setFiltros((f) => ({ ...f, lawyerId: e.target.value }))}
              >
                <option value="">Todos</option>
                {membros.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name || m.id.slice(0, 8)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                CLIENTE
              </label>
              <select
                className="w-full px-3 rounded-xl text-sm outline-none"
                style={inputStyle}
                value={filtros.clientId || ''}
                onChange={(e) => setFiltros((f) => ({ ...f, clientId: e.target.value }))}
              >
                <option value="">Todos</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name || c.id.slice(0, 8)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                STATUS
              </label>
              <select
                className="w-full px-3 rounded-xl text-sm outline-none"
                style={inputStyle}
                value={filtros.status || ''}
                onChange={(e) =>
                  setFiltros((f) => ({ ...f, status: e.target.value as FinanceStatus | '' }))
                }
              >
                <option value="">Todos</option>
                {(Object.keys(FINANCE_STATUS_LABEL) as FinanceStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {FINANCE_STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                BUSCA
              </label>
              <input
                className="w-full px-3 rounded-xl text-sm outline-none"
                style={inputStyle}
                placeholder="Descrição, cliente…"
                value={filtros.busca || ''}
                onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))}
              />
            </div>
          </div>
        </GlassCard>
      )}

      <GlassCard intensity={0.3} style={{ padding: 0, overflow: 'hidden' }}>
        <div
          className="px-4 py-3 flex items-center justify-between"
          style={{ borderBottom: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)' }}
        >
          <h2 className="text-sm font-bold" style={{ color: title }}>
            Lançamentos ({filtrados.length})
          </h2>
          {loading && <Loader2 size={14} className="animate-spin" style={{ color: muted }} />}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr style={{ color: muted, textAlign: 'left' }}>
                <th className="px-4 py-2 font-semibold">Descrição</th>
                <th className="px-4 py-2 font-semibold">Cliente</th>
                <th className="px-4 py-2 font-semibold">Advogado</th>
                <th className="px-4 py-2 font-semibold">Status</th>
                <th className="px-4 py-2 font-semibold">Vencimento</th>
                <th className="px-4 py-2 font-semibold">Forma</th>
                <th className="px-4 py-2 font-semibold text-right">Valor</th>
                <th className="px-4 py-2 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((l) => (
                <motion.tr
                  key={l.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  style={{
                    borderTop: isLight ? '1px solid #F0F0F0' : '1px solid rgba(255,255,255,0.04)',
                    color: title,
                  }}
                >
                  <td className="px-4 py-3">
                    <div className="font-medium max-w-[220px] truncate">{l.descricao || '—'}</div>
                    <div style={{ color: muted }}>
                      {l.tipo === 'entrada' ? 'Entrada' : 'Saída'} · {FINANCE_ORIGEM_LABEL[l.origem]}
                      {l.etapa ? ` · ${FINANCE_ETAPA_LABEL[l.etapa]}` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3">{l.client_name || '—'}</td>
                  <td className="px-4 py-3">{l.lawyer_name || '—'}</td>
                  <td className="px-4 py-3">
                    <span
                      className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold"
                      style={{
                        color: FINANCE_STATUS_COLOR[l.status],
                        background: `${FINANCE_STATUS_COLOR[l.status]}22`,
                      }}
                    >
                      {FINANCE_STATUS_LABEL[l.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3">{formatarDataBR(l.vencimento)}</td>
                  <td className="px-4 py-3">{l.forma_pagamento || '—'}</td>
                  <td
                    className="px-4 py-3 text-right font-bold"
                    style={{ color: l.tipo === 'saida' ? '#F59E0B' : title }}
                  >
                    {l.tipo === 'saida' ? '−' : ''}
                    {formatarBRL(l.valor)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {(l.status === 'a_receber' || l.status === 'atrasado') &&
                        l.tipo === 'entrada' && (
                          <button
                            type="button"
                            title="Marcar pago"
                            onClick={() => void marcarPago(l.id)}
                            className="p-1.5 rounded-lg hover:bg-white/5"
                            style={{ color: '#22C55E' }}
                          >
                            <CheckCircle2 size={14} />
                          </button>
                        )}
                      <label
                        className="p-1.5 rounded-lg hover:bg-white/5 cursor-pointer"
                        style={{ color: muted }}
                        title="Anexar comprovante"
                      >
                        <Paperclip size={14} />
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            if (f) void anexarComprovante(l.id, f)
                          }}
                        />
                      </label>
                      {l.comprovante_path && (
                        <button
                          type="button"
                          title="Ver comprovante"
                          onClick={() => void abrirComprovante(l.comprovante_path!)}
                          className="p-1.5 rounded-lg hover:bg-white/5"
                          style={{ color: '#D4AF37' }}
                        >
                          <FileText size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        title="Excluir"
                        onClick={() => void excluirLancamento(l.id)}
                        className="p-1.5 rounded-lg hover:bg-white/5"
                        style={{ color: '#EF4444' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </motion.tr>
              ))}
              {!loading && filtrados.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center" style={{ color: muted }}>
                    Nenhum lançamento encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </GlassCard>

      <LargeModal
        open={showManual}
        onClose={() => setShowManual(false)}
        title="Novo lançamento"
        isLight={isLight}
        footer={(requestClose) => (
          <>
            <button
              type="button"
              onClick={requestClose}
              className="h-11 rounded-xl px-4 text-xs"
              style={{ color: muted }}
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void salvarManual()}
              className="btn-gold h-11 rounded-xl px-5 text-xs font-bold inline-flex items-center gap-2"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              Salvar
            </button>
          </>
        )}
      >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                  TIPO
                </label>
                <select
                  className="w-full px-3 rounded-xl text-sm outline-none"
                  style={inputStyle}
                  value={form.tipo}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, tipo: e.target.value as FinanceTipo }))
                  }
                >
                  <option value="entrada">Entrada</option>
                  <option value="saida">Saída</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                  STATUS
                </label>
                <select
                  className="w-full px-3 rounded-xl text-sm outline-none"
                  style={inputStyle}
                  value={form.status}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, status: e.target.value as FinanceStatus }))
                  }
                >
                  <option value="a_receber">A receber</option>
                  <option value="pago">Pago</option>
                  <option value="atrasado">Atrasado</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                  DESCRIÇÃO
                </label>
                <input
                  className="w-full px-3 rounded-xl text-sm outline-none"
                  style={inputStyle}
                  value={form.descricao}
                  onChange={(e) => setForm((f) => ({ ...f, descricao: e.target.value }))}
                  placeholder="Ex.: honorário intermediário, aluguel…"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                  VALOR
                </label>
                <input
                  className="w-full px-3 rounded-xl text-sm outline-none"
                  style={inputStyle}
                  value={form.valorTexto}
                  onChange={(e) => {
                    const centavos = digitosParaCentavos(e.target.value)
                    setForm((f) => ({
                      ...f,
                      valorTexto: formatarCentavosBRL(centavos),
                      valor: centavos ? centavosParaReais(centavos) : null,
                    }))
                  }}
                  placeholder="R$ 0,00"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                  VENCIMENTO
                </label>
                <input
                  type="date"
                  className="w-full px-3 rounded-xl text-sm outline-none"
                  style={inputStyle}
                  value={form.vencimento}
                  onChange={(e) => setForm((f) => ({ ...f, vencimento: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                  FORMA DE PAGAMENTO
                </label>
                <select
                  className="w-full px-3 rounded-xl text-sm outline-none"
                  style={inputStyle}
                  value={form.forma_pagamento}
                  onChange={(e) => setForm((f) => ({ ...f, forma_pagamento: e.target.value }))}
                >
                  {FORMAS_PAGAMENTO.map((fp) => (
                    <option key={fp} value={fp}>
                      {fp}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                  CATEGORIA
                </label>
                <select
                  className="w-full px-3 rounded-xl text-sm outline-none"
                  style={inputStyle}
                  value={form.categoria_id}
                  onChange={(e) => setForm((f) => ({ ...f, categoria_id: e.target.value }))}
                >
                  <option value="">—</option>
                  {categorias
                    .filter((c) => c.tipo === 'ambos' || c.tipo === form.tipo)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                  CLIENTE
                </label>
                <select
                  className="w-full px-3 rounded-xl text-sm outline-none"
                  style={inputStyle}
                  value={form.client_id}
                  onChange={(e) => setForm((f) => ({ ...f, client_id: e.target.value }))}
                >
                  <option value="">—</option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                  ADVOGADO
                </label>
                <select
                  className="w-full px-3 rounded-xl text-sm outline-none"
                  style={inputStyle}
                  value={form.lawyer_id}
                  onChange={(e) => setForm((f) => ({ ...f, lawyer_id: e.target.value }))}
                >
                  <option value="">—</option>
                  {membros.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                  COMPROVANTE
                </label>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="w-full text-xs"
                  style={{ color: muted }}
                  onChange={(e) => setArquivo(e.target.files?.[0] || null)}
                />
              </div>
            </div>
      </LargeModal>

      {/* Modal êxito */}
      {showExito && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(8px)' }}
          onClick={() => setShowExito(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl p-5"
            style={{
              background: isLight ? '#fff' : '#141410',
              border: '1px solid rgba(212,175,55,0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold" style={{ color: title }}>
                Lançar honorários de êxito
              </h3>
              <button type="button" onClick={() => setShowExito(false)} style={{ color: muted }}>
                <X size={18} />
              </button>
            </div>
            <p className="text-xs mb-4" style={{ color: muted }}>
              Quando o benefício/processo for concedido, informe o valor dos atrasados. O sistema
              aplica o percentual (ou valor fixo) dos honorários finais em Dados de contrato.
            </p>
            <div className="space-y-3">
              <div>
                <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                  CLIENTE
                </label>
                <select
                  className="w-full px-3 rounded-xl text-sm outline-none"
                  style={inputStyle}
                  value={exitoClientId}
                  onChange={(e) => setExitoClientId(e.target.value)}
                >
                  <option value="">Selecione…</option>
                  {clientesComFeeFinal.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {clientesComFeeFinal.length === 0 && (
                  <p className="text-[10px] mt-1" style={{ color: '#EF4444' }}>
                    Nenhum cliente com honorários finais cadastrados.
                  </p>
                )}
              </div>
              {feeExito && (
                <div
                  className="px-3 py-2 rounded-xl text-xs"
                  style={{
                    background: isLight ? '#F8F8F8' : 'rgba(212,175,55,0.08)',
                    color: muted,
                  }}
                >
                  Honorários finais:{' '}
                  {feeExito.tipo === 'percentual'
                    ? `${feeExito.valor}% sobre atrasados`
                    : formatarBRL(feeExito.valor)}
                  {feeExito.descricao ? ` — ${feeExito.descricao}` : ''}
                </div>
              )}
              <div>
                <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                  VALOR DOS ATRASADOS
                </label>
                <input
                  className="w-full px-3 rounded-xl text-sm outline-none"
                  style={inputStyle}
                  value={exitoAtrasadosTexto}
                  onChange={(e) => {
                    const centavos = digitosParaCentavos(e.target.value)
                    setExitoAtrasadosTexto(formatarCentavosBRL(centavos))
                    setExitoAtrasados(centavos ? centavosParaReais(centavos) : null)
                  }}
                  placeholder="R$ 0,00"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                    VENCIMENTO
                  </label>
                  <input
                    type="date"
                    className="w-full px-3 rounded-xl text-sm outline-none"
                    style={inputStyle}
                    value={exitoVencimento}
                    onChange={(e) => setExitoVencimento(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold tracking-widest block mb-1" style={{ color: muted }}>
                    FORMA
                  </label>
                  <select
                    className="w-full px-3 rounded-xl text-sm outline-none"
                    style={inputStyle}
                    value={exitoForma}
                    onChange={(e) => setExitoForma(e.target.value)}
                  >
                    {FORMAS_PAGAMENTO.map((fp) => (
                      <option key={fp} value={fp}>
                        {fp}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {exitoAtrasados != null && feeExito && (
                <div className="text-sm font-bold" style={{ color: '#D4AF37' }}>
                  Honorário calculado: {formatarBRL(valorExitoPreview)}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setShowExito(false)}
                className="px-4 py-2 rounded-xl text-xs"
                style={{ color: muted }}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void lancarExito()}
                className="px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2"
                style={{ background: 'linear-gradient(135deg,#D4AF37,#B8941F)', color: '#000' }}
              >
                {saving && <Loader2 size={14} className="animate-spin" />}
                Lançar
              </button>
            </div>
          </div>
        </div>
      )}
    </PageContainer>
  )
}
