'use client'
import { useState, useEffect, useMemo } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { motion } from 'framer-motion'
import { Clock, Plus, Trash2, AlertTriangle, CheckCircle, Calendar, Search, UserSearch, Loader2, Check, X, Pencil } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { ClienteCombobox } from '@/components/clientes/ClienteCombobox'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageTitle } from '@/components/ui/PageTitle'
import { MarpleModal } from '@/components/ui/MarpleModalPortal'
import { ImportarPrazosDjen } from '@/components/prazos/ImportarPrazosDjen'
import {
  carregarMembrosEscritorio,
  carregarNomesForaDaEquipe,
  rotuloResponsavel,
  ROTULO_SEM_RESPONSAVEL,
  type MembroEquipe,
} from '@/lib/equipe'
import { useOfficeScope } from '@/components/providers/OfficeProvider'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

const TIPOS_PRAZO = [
  'Prazo para contestação', 'Prazo para recurso', 'Prazo para réplica',
  'Audiência', 'Perícia médica', 'Prazo para embargos',
  'Prazo para apelação', 'Prazo para agravo', 'Protocolo de petição',
  'Prazo para manifestação', 'Julgamento', 'Outro',
]

interface Prazo {
  id: string; titulo: string; tipo: string; data_prazo: string
  processo: string; cliente: string; prioridade: string
  concluido: boolean; created_at: string; lawyer_id?: string
  assigned_lawyer_id?: string | null
  origem?: string | null
  observacao?: string | null
  confirmacao_status?: string | null
  resumo_ia?: string | null
  conta_prazo?: string | null
  vinculo?: string | null
  data_prazo_sugerida?: string | null
}

const ROTULO_TODOS_RESPONSAVEIS = 'todos'
const ROTULO_FILTRO_SEM_RESPONSAVEL = 'sem_responsavel'

export default function PrazosPage() {
  const { officeIds, isAllMode, accessible, loadMemberIdsOfScope } = useOfficeScope()
  const [isLight, setIsLight] = useState(false)
  const [prazos, setPrazos] = useState<(Prazo & { office_id?: string | null })[]>([])
  const [clientes, setClientes] = useState<any[]>([])
  const [showForm, setShowForm] = useState(false)
  const [showBusca, setShowBusca] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [filtro, setFiltro] = useState<'todos' | 'pendentes' | 'urgentes' | 'concluidos' | 'a_confirmar'>('pendentes')
  const [membros, setMembros] = useState<MembroEquipe[]>([])
  const [nomesExtras, setNomesExtras] = useState<Record<string, string>>({})
  const [filtroResponsavel, setFiltroResponsavel] = useState<string>(ROTULO_TODOS_RESPONSAVEIS)
  const [salvandoResponsavelId, setSalvandoResponsavelId] = useState<string | null>(null)
  const [erroResponsavelId, setErroResponsavelId] = useState<string | null>(null)
  const [ajustandoId, setAjustandoId] = useState<string | null>(null)
  const [dataAjuste, setDataAjuste] = useState('')
  const [acaoIntimacaoId, setAcaoIntimacaoId] = useState<string | null>(null)
  const [form, setForm] = useState({
    titulo: '', tipo: '', data_prazo: '', processo: '',
    cliente: '', prioridade: 'normal',
  })
  const nomeOffice = (id?: string | null) =>
    accessible.find((o) => o.id === id)?.nome || '—'

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const time = await carregarMembrosEscritorio(supabase, user.id, officeIds)
      setMembros(time)
      const memberIds = await loadMemberIdsOfScope()

      let prazosQ = supabase.from('prazos').select('*').order('data_prazo', { ascending: true })
      let cliQ = supabase.from('clients').select('id, name').order('name')
      if (officeIds.length === 1) {
        prazosQ = prazosQ.eq('office_id', officeIds[0])
        cliQ = cliQ.eq('office_id', officeIds[0])
      } else if (officeIds.length > 1) {
        prazosQ = prazosQ.in('office_id', officeIds)
        cliQ = cliQ.in('office_id', officeIds)
      } else {
        prazosQ = prazosQ.in('lawyer_id', memberIds)
        cliQ = cliQ.in('lawyer_id', memberIds)
      }

      const [{ data: p, error: pErr }, { data: cli, error: cErr }] = await Promise.all([prazosQ, cliQ])
      let listaPrazos = (p as Prazo[]) || []
      let listaCli = cli || []
      if (pErr || cErr) {
        const [{ data: p2 }, { data: c2 }] = await Promise.all([
          supabase.from('prazos').select('*').in('lawyer_id', memberIds).order('data_prazo', { ascending: true }),
          supabase.from('clients').select('id, name').in('lawyer_id', memberIds).order('name'),
        ])
        listaPrazos = (p2 as Prazo[]) || []
        listaCli = c2 || []
      }
      // Descarta intimações rejeitadas da lista principal
      listaPrazos = listaPrazos.filter((pr) => pr.confirmacao_status !== 'descartado')
      setPrazos(listaPrazos)
      setClientes(listaCli)

      const idsForaDaEquipe = listaPrazos
        .map((pr) => pr.assigned_lawyer_id)
        .filter((id): id is string => Boolean(id) && !time.some((m) => m.id === id))
      if (idsForaDaEquipe.length > 0) {
        setNomesExtras(await carregarNomesForaDaEquipe(supabase, idsForaDaEquipe))
      }

      if (typeof window !== 'undefined') {
        const foco = new URLSearchParams(window.location.search).get('foco')
        if (foco) {
          const temPendencia = listaPrazos.some(
            (pr) => pr.id === foco && pr.confirmacao_status === 'a_confirmar',
          )
          if (temPendencia) setFiltro('a_confirmar')
        }
      }
    }
    void load()
  }, [officeIds.join(','), loadMemberIdsOfScope])

  function handleImportado(novos: Prazo[]) {
    setPrazos(prev => {
      const idsAtuais = new Set(prev.map(p => p.id))
      const semDuplicar = novos.filter(n => !idsAtuais.has(n.id))
      return [...prev, ...semDuplicar].sort((a, b) => a.data_prazo.localeCompare(b.data_prazo))
    })
  }

  async function atribuirResponsavel(id: string, novoId: string | null) {
    const anterior = prazos.find(p => p.id === id)?.assigned_lawyer_id ?? null
    setErroResponsavelId(null)
    setSalvandoResponsavelId(id)
    setPrazos(prev => prev.map(p => p.id === id ? { ...p, assigned_lawyer_id: novoId } : p))
    const { error } = await supabase.from('prazos').update({ assigned_lawyer_id: novoId }).eq('id', id)
    if (error) {
      setPrazos(prev => prev.map(p => p.id === id ? { ...p, assigned_lawyer_id: anterior } : p))
      setErroResponsavelId(id)
    }
    setSalvandoResponsavelId(null)
  }

  function diasRestantes(data: string) {
    const hoje = new Date(); hoje.setHours(0,0,0,0)
    const prazo = new Date(data + 'T00:00:00')
    return Math.ceil((prazo.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24))
  }

  function statusPrazo(p: Prazo) {
    if (p.concluido) return { label: 'Concluído', color: '#22C55E', icon: CheckCircle }
    const dias = diasRestantes(p.data_prazo)
    if (dias < 0) return { label: 'Vencido', color: '#EF4444', icon: AlertTriangle }
    if (dias <= 3) return { label: `${dias}d — URGENTE`, color: '#EF4444', icon: AlertTriangle }
    if (dias <= 7) return { label: `${dias}d — Atenção`, color: '#F59E0B', icon: Clock }
    return { label: `${dias} dias`, color: '#22C55E', icon: Clock }
  }

  async function salvarPrazo() {
    if (!form.titulo || !form.data_prazo) return
    setSalvando(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const officeIdInsert = officeIds.length === 1 ? officeIds[0] : officeIds[0] || null
    const { data } = await supabase.from('prazos').insert({
      lawyer_id: user.id, ...form, concluido: false,
      office_id: officeIdInsert,
    }).select().single()
    if (data) setPrazos(prev => [...prev, data as Prazo].sort((a, b) => a.data_prazo.localeCompare(b.data_prazo)))
    setForm({ titulo: '', tipo: '', data_prazo: '', processo: '', cliente: '', prioridade: 'normal' })
    setShowForm(false)
    setSalvando(false)
  }

  async function toggleConcluido(id: string, atual: boolean) {
    await supabase.from('prazos').update({ concluido: !atual }).eq('id', id)
    setPrazos(prev => prev.map(p => p.id === id ? { ...p, concluido: !atual } : p))
  }

  async function excluir(id: string) {
    await supabase.from('prazos').delete().eq('id', id)
    setPrazos(prev => prev.filter(p => p.id !== id))
  }

  async function confirmarIntimacao(id: string) {
    setAcaoIntimacaoId(id)
    const { error } = await supabase
      .from('prazos')
      .update({ confirmacao_status: 'confirmado' })
      .eq('id', id)
    if (!error) {
      setPrazos((prev) =>
        prev.map((p) => (p.id === id ? { ...p, confirmacao_status: 'confirmado' } : p)),
      )
    }
    setAcaoIntimacaoId(null)
  }

  async function descartarIntimacao(id: string) {
    setAcaoIntimacaoId(id)
    const { error } = await supabase
      .from('prazos')
      .update({ confirmacao_status: 'descartado', concluido: true })
      .eq('id', id)
    if (!error) {
      setPrazos((prev) => prev.filter((p) => p.id !== id))
    }
    setAcaoIntimacaoId(null)
    setAjustandoId(null)
  }

  async function ajustarDataIntimacao(id: string) {
    if (!dataAjuste) return
    setAcaoIntimacaoId(id)
    const { error } = await supabase
      .from('prazos')
      .update({ data_prazo: dataAjuste, confirmacao_status: 'ajustado' })
      .eq('id', id)
    if (!error) {
      setPrazos((prev) =>
        prev.map((p) =>
          p.id === id
            ? { ...p, data_prazo: dataAjuste, confirmacao_status: 'ajustado' }
            : p,
        ),
      )
      setAjustandoId(null)
      setDataAjuste('')
    }
    setAcaoIntimacaoId(null)
  }

  const prazosFiltrados = prazos.filter(p => {
    if (filtro === 'a_confirmar') return p.confirmacao_status === 'a_confirmar' && !p.concluido
    if (filtro === 'concluidos' && !p.concluido) return false
    if (filtro === 'pendentes' && (p.concluido || p.confirmacao_status === 'a_confirmar')) return false
    if (filtro === 'urgentes' && (p.concluido || p.confirmacao_status === 'a_confirmar' || diasRestantes(p.data_prazo) > 7)) return false
    if (filtroResponsavel === ROTULO_FILTRO_SEM_RESPONSAVEL) return !p.assigned_lawyer_id
    if (filtroResponsavel !== ROTULO_TODOS_RESPONSAVEIS) return p.assigned_lawyer_id === filtroResponsavel
    return true
  })

  const urgentes = prazos.filter(p => !p.concluido && p.confirmacao_status !== 'a_confirmar' && diasRestantes(p.data_prazo) <= 3).length
  const pendentes = prazos.filter(p => !p.concluido && p.confirmacao_status !== 'a_confirmar').length
  const aConfirmar = prazos.filter(p => !p.concluido && p.confirmacao_status === 'a_confirmar').length
  const inputCls = "input-glass w-full px-4 text-sm"
  // Mantém visível o responsável que já não está mais na equipe, senão o
  // <select> trocaria a atribuição sozinho ao abrir a tela (mesmo cuidado de
  // PainelCrmCliente para o "Responsável pelo Atendimento" do cliente).
  const responsaveisParaFiltro = useMemo(() => {
    const idsNaLista = new Set(prazos.map(p => p.assigned_lawyer_id).filter(Boolean) as string[])
    const foraDaEquipe = Array.from(idsNaLista).filter(id => !membros.some(m => m.id === id))
    return { membros, foraDaEquipe }
  }, [prazos, membros])

  return (
    <PageContainer
      title={<PageTitle icon={Clock} lead="Controle de" accent="Prazos" iconSize={28} />}
      subtitle="Prazos processuais, intimações DJEN a confirmar e alertas de vencimento"
      actions={
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowBusca(v => !v)}
            className="btn-glass flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-bold transition-colors"
            style={{
              background: showBusca ? 'rgba(212,175,55,0.15)' : undefined,
              color: '#D4AF37',
              border: '1px solid rgba(212,175,55,0.35)',
            }}
          >
            <UserSearch size={16}/> Buscar por OAB/CPF
          </button>
          <button onClick={() => setShowForm(true)} className="btn-gold flex items-center gap-2 px-5 py-3 rounded-xl text-sm">
            <Plus size={16}/> Novo Prazo
          </button>
        </div>
      }
    >

      {/* BUSCA AUTOMÁTICA (DJEN/CNJ) */}
      {showBusca && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
          <GlassCard intensity={0.3} style={{ padding: 20 }}>
            <ImportarPrazosDjen isLight={isLight} onImportado={handleImportado} />
          </GlassCard>
        </motion.div>
      )}

      {/* STATS */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mb-6">
        {[
          { label: 'Total', value: prazos.length, color: '#D4AF37' },
          { label: 'A confirmar', value: aConfirmar, color: '#F59E0B' },
          { label: 'Pendentes', value: pendentes, color: '#D4AF37' },
          { label: 'Urgentes (≤3d)', value: urgentes, color: '#EF4444' },
          { label: 'Concluídos', value: prazos.filter(p => p.concluido).length, color: '#22C55E' },
        ].map(({ label, value, color }) => (
          <GlassCard key={label} intensity={0.8} style={{ padding: 18 }}>
            <div className="text-2xl font-black mb-1" style={{ color }}>{value}</div>
            <div className="text-xs text-gray-500">{label}</div>
          </GlassCard>
        ))}
      </div>

      {/* FILTROS */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <div className="flex items-center gap-2 flex-wrap">
          {([
            { id: 'pendentes' as const, label: 'Pendentes' },
            { id: 'a_confirmar' as const, label: aConfirmar > 0 ? `A confirmar (${aConfirmar})` : 'A confirmar' },
            { id: 'urgentes' as const, label: 'Urgentes' },
            { id: 'todos' as const, label: 'Todos' },
            { id: 'concluidos' as const, label: 'Concluídos' },
          ]).map(({ id, label }) => (
            <button key={id} onClick={() => setFiltro(id)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
              style={{ background: filtro === id ? 'rgba(212,175,55,0.15)' : 'transparent', color: filtro === id ? '#D4AF37' : '#888', border: filtro === id ? '1px solid rgba(212,175,55,0.3)' : '1px solid transparent' }}>
              {label}
            </button>
          ))}
        </div>
        {membros.length > 1 && (
          <select
            value={filtroResponsavel}
            onChange={e => setFiltroResponsavel(e.target.value)}
            className="input-glass px-3 text-xs"
            style={{ height: 34, maxWidth: 220 }}
          >
            <option value={ROTULO_TODOS_RESPONSAVEIS} style={{ background: '#111' }}>Todos os responsáveis</option>
            <option value={ROTULO_FILTRO_SEM_RESPONSAVEL} style={{ background: '#111' }}>{ROTULO_SEM_RESPONSAVEL}</option>
            {responsaveisParaFiltro.membros.map(m => (
              <option key={m.id} value={m.id} style={{ background: '#111' }}>{m.name?.trim() || 'Membro sem nome'}</option>
            ))}
            {responsaveisParaFiltro.foraDaEquipe.map(id => (
              <option key={id} value={id} style={{ background: '#111' }}>
                {rotuloResponsavel(id, membros, nomesExtras).texto}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* LISTA */}
      <div className="space-y-2">
        {prazosFiltrados.length === 0 && (
          <GlassCard intensity={0.2} style={{ padding: 32 }}>
            <div className="text-center">
              <Calendar size={36} color="#555" className="mx-auto mb-3"/>
              <p className="text-sm font-medium" style={{ color: isLight ? '#5E5E5E' : '#bbb' }}>
                {filtro === 'pendentes'
                  ? 'Nenhum prazo pendente'
                  : filtro === 'a_confirmar'
                    ? 'Nenhuma intimação a confirmar'
                    : filtro === 'urgentes'
                      ? 'Nenhum prazo urgente'
                      : filtro === 'concluidos'
                        ? 'Nenhum prazo concluído'
                        : 'Nenhum prazo encontrado'}
              </p>
              <p className="text-xs mt-1 text-gray-500">
                {filtro === 'pendentes'
                  ? 'Prazos em aberto aparecerão aqui.'
                  : 'Ajuste o filtro ou cadastre um novo prazo.'}
              </p>
              <button type="button" onClick={() => setShowForm(true)} className="btn-gold mt-3 px-4 py-2 rounded-xl text-sm">Adicionar prazo</button>
            </div>
          </GlassCard>
        )}
        {prazosFiltrados.map(p => {
          const status = statusPrazo(p)
          const Icon = status.icon
          return (
            <motion.div key={p.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
              <GlassCard intensity={0.5} style={{ padding: 18 }}>
                <div className="flex items-center gap-3">
                  <button onClick={() => toggleConcluido(p.id, p.concluido)}
                    className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 transition-all"
                    style={{ background: p.concluido ? 'rgba(34,197,94,0.2)' : 'rgba(255,255,255,0.05)', border: `1px solid ${p.concluido ? '#22C55E' : 'rgba(255,255,255,0.1)'}` }}>
                    {p.concluido && <CheckCircle size={14} color="#22C55E"/>}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                      <span className="text-sm font-bold" style={{ color: isLight ? '#1E1E1E' : '#fff', textDecoration: p.concluido ? 'line-through' : 'none', opacity: p.concluido ? 0.5 : 1 }}>
                        {p.titulo}
                      </span>
                      {p.tipo && <span className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: 'rgba(212,175,55,0.1)', color: '#D4AF37' }}>{p.tipo}</span>}
                      {p.confirmacao_status === 'a_confirmar' && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: 'rgba(245,158,11,0.15)', color: '#F59E0B' }}>A confirmar</span>
                      )}
                      {p.vinculo === 'sem_vinculo' && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: 'rgba(239,68,68,0.12)', color: '#EF4444' }}>Sem vínculo</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-[10px] text-gray-500 flex-wrap">
                      {p.cliente && <span>👤 {p.cliente}</span>}
                      {p.processo && <span>📁 {p.processo}</span>}
                      <span>📅 {new Date(p.data_prazo + 'T00:00:00').toLocaleDateString('pt-BR')}</span>
                      {isAllMode && (
                        <span>🏢 {nomeOffice((p as Prazo & { office_id?: string }).office_id)}</span>
                      )}
                      {p.origem === 'djen' && (
                        <span className="flex items-center gap-1" style={{ color: '#3B82F6' }}><Search size={9}/> DJEN</span>
                      )}
                    </div>
                    {p.resumo_ia && (
                      <p className="text-[10px] mt-1" style={{ color: isLight ? '#555' : '#999' }}>{p.resumo_ia}</p>
                    )}
                    {p.conta_prazo && (
                      <p className="text-[10px] mt-0.5" style={{ color: '#888' }} title={p.conta_prazo}>
                        Conta: {p.conta_prazo.length > 160 ? `${p.conta_prazo.slice(0, 160)}…` : p.conta_prazo}
                      </p>
                    )}
                    {!p.resumo_ia && p.observacao && (
                      <p className="text-[10px] mt-1 truncate" style={{ color: '#666' }} title={p.observacao}>{p.observacao}</p>
                    )}
                    {p.confirmacao_status === 'a_confirmar' && (
                      <div className="flex items-center gap-2 mt-2 flex-wrap">
                        <button
                          type="button"
                          disabled={acaoIntimacaoId === p.id}
                          onClick={() => confirmarIntimacao(p.id)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold"
                          style={{ background: 'rgba(34,197,94,0.15)', color: '#22C55E', border: '1px solid rgba(34,197,94,0.35)' }}
                        >
                          <Check size={11} /> Confirmar
                        </button>
                        <button
                          type="button"
                          disabled={acaoIntimacaoId === p.id}
                          onClick={() => {
                            setAjustandoId(p.id)
                            setDataAjuste(p.data_prazo)
                          }}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold"
                          style={{ background: 'rgba(59,130,246,0.12)', color: '#3B82F6', border: '1px solid rgba(59,130,246,0.3)' }}
                        >
                          <Pencil size={11} /> Ajustar data
                        </button>
                        <button
                          type="button"
                          disabled={acaoIntimacaoId === p.id}
                          onClick={() => descartarIntimacao(p.id)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold"
                          style={{ background: 'rgba(239,68,68,0.1)', color: '#EF4444', border: '1px solid rgba(239,68,68,0.3)' }}
                        >
                          <X size={11} /> Descartar
                        </button>
                      </div>
                    )}
                    {ajustandoId === p.id && (
                      <div className="flex items-center gap-2 mt-2">
                        <input
                          type="date"
                          value={dataAjuste}
                          onChange={(e) => setDataAjuste(e.target.value)}
                          className="input-glass px-2 text-xs"
                          style={{ height: 30 }}
                        />
                        <button
                          type="button"
                          disabled={!dataAjuste || acaoIntimacaoId === p.id}
                          onClick={() => ajustarDataIntimacao(p.id)}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold btn-gold"
                        >
                          Salvar data
                        </button>
                        <button
                          type="button"
                          onClick={() => { setAjustandoId(null); setDataAjuste('') }}
                          className="text-[10px]"
                          style={{ color: '#888' }}
                        >
                          Cancelar
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <div className="flex flex-col items-end gap-0.5">
                      <select
                        value={p.assigned_lawyer_id || ''}
                        disabled={salvandoResponsavelId === p.id}
                        onChange={e => atribuirResponsavel(p.id, e.target.value || null)}
                        className="text-[10px] font-medium rounded-lg px-2 cursor-pointer"
                        style={{
                          height: 26,
                          background: isLight ? '#F3F3F3' : 'rgba(255,255,255,0.04)',
                          color: p.assigned_lawyer_id ? (isLight ? '#1E1E1E' : '#ccc') : '#777',
                          border: '1px solid rgba(255,255,255,0.1)',
                          maxWidth: 140,
                        }}
                      >
                        <option value="" style={{ background: '#111' }}>{ROTULO_SEM_RESPONSAVEL}</option>
                        {membros.map(m => (
                          <option key={m.id} value={m.id} style={{ background: '#111' }}>{m.name?.trim() || 'Membro sem nome'}</option>
                        ))}
                        {p.assigned_lawyer_id && !membros.some(m => m.id === p.assigned_lawyer_id) && (
                          <option value={p.assigned_lawyer_id} style={{ background: '#111' }}>
                            {rotuloResponsavel(p.assigned_lawyer_id, membros, nomesExtras).texto}
                          </option>
                        )}
                      </select>
                      {salvandoResponsavelId === p.id && <span className="text-[9px] flex items-center gap-1" style={{ color: '#888' }}><Loader2 size={9} className="animate-spin"/> salvando...</span>}
                      {erroResponsavelId === p.id && <span className="text-[9px]" style={{ color: '#EF4444' }}>Falha ao salvar</span>}
                    </div>
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full" style={{ background: `${status.color}18`, border: `1px solid ${status.color}33` }}>
                      <Icon size={12} color={status.color}/>
                      <span className="text-[10px] font-bold" style={{ color: status.color }}>{status.label}</span>
                    </div>
                    <button onClick={() => excluir(p.id)} className="p-1.5 rounded-lg hover:bg-red-500/10 transition-all" style={{ color: '#EF4444' }}>
                      <Trash2 size={14}/>
                    </button>
                  </div>
                </div>
              </GlassCard>
            </motion.div>
          )
        })}
      </div>

      <MarpleModal
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Novo Prazo"
        isLight={isLight}
        maxWidthClass="max-w-md"
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={salvarPrazo}
              disabled={salvando || !form.titulo || !form.data_prazo}
              className="btn-gold flex-1 py-2.5 rounded-xl text-sm font-bold"
            >
              {salvando ? 'Salvando...' : 'Salvar Prazo'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2.5 rounded-xl text-sm"
              style={{ border: '1px solid rgba(255,255,255,0.1)', color: '#888' }}
            >
              Cancelar
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <div>
            <label htmlFor="prazo-titulo" className="block text-xs text-gray-400 mb-1">Título *</label>
            <input
              id="prazo-titulo"
              name="titulo"
              value={form.titulo}
              onChange={e => setForm(f => ({ ...f, titulo: e.target.value }))}
              placeholder="Ex: Prazo para contestação"
              className={inputCls}
              style={{ height: 44 }}
              spellCheck={true}
              autoComplete="off"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prazo-tipo" className="block text-xs text-gray-400 mb-1">Tipo</label>
              <select
                id="prazo-tipo"
                name="tipo"
                value={form.tipo}
                onChange={e => setForm(f => ({ ...f, tipo: e.target.value }))}
                className={inputCls}
                style={{ height: 44 }}
              >
                <option value="" style={{ background: '#111' }}>Selecionar...</option>
                {TIPOS_PRAZO.map(t => <option key={t} value={t} style={{ background: '#111' }}>{t}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="prazo-data" className="block text-xs text-gray-400 mb-1">Data do prazo *</label>
              <input
                id="prazo-data"
                name="data_prazo"
                type="date"
                value={form.data_prazo}
                onChange={e => setForm(f => ({ ...f, data_prazo: e.target.value }))}
                className={inputCls}
                style={{ height: 44 }}
              />
            </div>
          </div>
          <div>
            <label htmlFor="prazo-processo" className="block text-xs text-gray-400 mb-1">Número do processo</label>
            <input
              id="prazo-processo"
              name="processo"
              value={form.processo}
              onChange={e => setForm(f => ({ ...f, processo: e.target.value }))}
              placeholder="Ex: 0000000-00.0000.4.01.0000"
              className={inputCls}
              style={{ height: 44 }}
              spellCheck={true}
              autoComplete="off"
            />
          </div>
          <div>
            <label htmlFor="prazo-cliente" className="block text-xs text-gray-400 mb-1">Cliente</label>
            <ClienteCombobox
              id="prazo-cliente"
              value={clientes.find((c) => c.name === form.cliente)?.id || ''}
              onChange={(_id, cliente) =>
                setForm((f) => ({ ...f, cliente: cliente?.name || '' }))
              }
              isLight={isLight}
              allowNone
              noneLabel="Selecionar cliente..."
              allowCreate
              aria-label="Cliente"
              style={{ height: 44 }}
            />
          </div>
          <div>
            <label htmlFor="prazo-prioridade" className="block text-xs text-gray-400 mb-1">Prioridade</label>
            <select
              id="prazo-prioridade"
              name="prioridade"
              value={form.prioridade}
              onChange={e => setForm(f => ({ ...f, prioridade: e.target.value }))}
              className={inputCls}
              style={{ height: 44 }}
            >
              <option value="baixa" style={{ background: '#111' }}>Baixa</option>
              <option value="normal" style={{ background: '#111' }}>Normal</option>
              <option value="alta" style={{ background: '#111' }}>Alta</option>
              <option value="urgente" style={{ background: '#111' }}>Urgente</option>
            </select>
          </div>
        </div>
      </MarpleModal>
    </PageContainer>
  )
}