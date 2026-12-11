'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useSearchParams } from 'next/navigation'
import { motion } from 'framer-motion'
import {
  CheckSquare,
  Columns3,
  List,
  Plus,
  Trash2,
  X,
  Calendar,
  Filter,
  Loader2,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { TarefaChecklist } from '@/components/tarefas/TarefaChecklist'
import {
  PRIORIDADE_COR,
  PRIORIDADE_ROTULO,
  STATUS_COR,
  STATUS_ROTULO,
  TASK_PRIORIDADES,
  TASK_STATUS,
  diasAtePrazo,
  novoChecklistItem,
  type TaskChecklistItem,
  type TaskPrioridade,
  type TaskRow,
  type TaskStatus,
} from '@/lib/tasks'
import { carregarMembrosEscritorio } from '@/lib/equipe'
import { listarCargosEscritorio, type OfficeRoleRow } from '@/lib/permissions/office-roles'
import { GRUPOS_AGENTES } from '@/lib/agentes/catalogo'
import { rotuloCargo } from '@/lib/permissions/cargos'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

type MembroUI = {
  id: string
  name: string | null
  cargo?: string | null
  roleNome?: string | null
  roleCor?: string | null
}

type ClienteOpt = { id: string; name: string }

type Visao = 'minhas' | 'equipe'
type Modo = 'lista' | 'quadro'

const AGENTES = GRUPOS_AGENTES.flatMap((g) =>
  g.agentes.map((a) => ({ key: a.key, nome: a.nome }))
)

function iniciais(nome: string | null | undefined) {
  if (!nome?.trim()) return '?'
  return nome
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

function AvatarCargo({
  membro,
  isLight,
}: {
  membro?: MembroUI | null
  isLight: boolean
}) {
  const cor = membro?.roleCor || '#D4AF37'
  const label =
    membro?.roleNome ||
    (membro?.cargo ? rotuloCargo(membro.cargo) : null) ||
    'Membro'
  return (
    <div className="flex items-center gap-2 min-w-0">
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
        style={{ background: `linear-gradient(135deg, ${cor}, #B8941F)`, color: '#000' }}
        title={membro?.name || ''}
      >
        {iniciais(membro?.name)}
      </div>
      <div className="min-w-0">
        <div className="text-xs font-semibold truncate" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
          {membro?.name || '—'}
        </div>
        <span
          className="inline-block text-[9px] px-1.5 py-0.5 rounded-full font-bold"
          style={{ background: `${cor}22`, color: cor }}
        >
          {label}
        </span>
      </div>
    </div>
  )
}

function PrazoBadge({ prazo, isLight }: { prazo: string | null; isLight: boolean }) {
  if (!prazo) return null
  const dias = diasAtePrazo(prazo)
  let color = isLight ? '#5E5E5E' : '#9ca3af'
  let label = prazo
  if (dias !== null) {
    if (dias < 0) {
      color = '#EF4444'
      label = `Atrasada ${Math.abs(dias)}d`
    } else if (dias === 0) {
      color = '#F59E0B'
      label = 'Hoje'
    } else if (dias <= 2) {
      color = '#F59E0B'
      label = `${dias}d`
    } else {
      label = prazo.slice(5).split('-').reverse().join('/')
    }
  }
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-medium" style={{ color }}>
      <Calendar size={10} /> {label}
    </span>
  )
}

export default function TarefasPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <Loader2 className="animate-spin" size={28} color="#D4AF37" />
        </div>
      }
    >
      <TarefasPageInner />
    </Suspense>
  )
}

function TarefasPageInner() {
  const searchParams = useSearchParams()
  const [isLight, setIsLight] = useState(false)
  const [loading, setLoading] = useState(true)
  const [tarefas, setTarefas] = useState<TaskRow[]>([])
  const [visao, setVisao] = useState<Visao>('minhas')
  const [modo, setModo] = useState<Modo>('quadro')
  const [membros, setMembros] = useState<MembroUI[]>([])
  const [cargos, setCargos] = useState<OfficeRoleRow[]>([])
  const [clientes, setClientes] = useState<ClienteOpt[]>([])
  const [userId, setUserId] = useState<string | null>(null)
  const [officeId, setOfficeId] = useState<string | null>(null)
  const [podeVerTodas, setPodeVerTodas] = useState(false)
  const [podeAtribuir, setPodeAtribuir] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [detalhe, setDetalhe] = useState<TaskRow | null>(null)

  const [filtroResponsavel, setFiltroResponsavel] = useState('')
  const [filtroCargo, setFiltroCargo] = useState('')
  const [filtroCliente, setFiltroCliente] = useState('')
  const [filtroPrazoAte, setFiltroPrazoAte] = useState('')

  const [form, setForm] = useState({
    titulo: '',
    descricao: '',
    responsavel_id: '',
    prioridade: 'normal' as TaskPrioridade,
    prazo: '',
    cliente_id: '',
    tipo_peticao: '',
    checklist: [] as TaskChecklistItem[],
  })

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const carregar = useCallback(async () => {
    setLoading(true)
    setErro(null)
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      setLoading(false)
      return
    }
    setUserId(user.id)

    const { data: me } = await supabase
      .from('lawyers')
      .select('id, office_id, name, cargo')
      .eq('id', user.id)
      .maybeSingle()

    setOfficeId(me?.office_id || null)
    if (!me?.office_id) {
      setTarefas([])
      setLoading(false)
      setErro('Associe-se a um escritório para usar Tarefas.')
      return
    }

    const time = await carregarMembrosEscritorio(supabase, user.id)
    const { data: lawyersExtra } = await supabase
      .from('lawyers')
      .select('id, name, cargo')
      .eq('office_id', me.office_id)

    const roles = await listarCargosEscritorio(supabase, me.office_id)
    setCargos(roles)

    const { data: memRoles } = await supabase
      .from('office_members')
      .select('lawyer_id, role_id')
      .eq('office_id', me.office_id)

    const roleByLawyer = new Map<string, string>()
    for (const m of memRoles || []) {
      if (m.role_id) roleByLawyer.set(m.lawyer_id, m.role_id)
    }
    const roleMap = new Map(roles.map((r) => [r.id, r]))

    const membrosUI: MembroUI[] = (lawyersExtra || time).map((m) => {
      const rid = roleByLawyer.get(m.id)
      const role = rid ? roleMap.get(rid) : undefined
      const law = (lawyersExtra || []).find((l) => l.id === m.id)
      return {
        id: m.id,
        name: m.name,
        cargo: law?.cargo ?? null,
        roleNome: role?.nome,
        roleCor: role?.cor,
      }
    })
    setMembros(membrosUI)

    const memberIds = membrosUI.map((m) => m.id)
    const { data: cli } = await supabase
      .from('clients')
      .select('id, name')
      .in('lawyer_id', memberIds.length ? memberIds : [user.id])
      .order('name')
    setClientes((cli as ClienteOpt[]) || [])

    const qs = new URLSearchParams()
    qs.set('visao', visao)
    if (filtroResponsavel) qs.set('responsavel', filtroResponsavel)
    if (filtroCargo) qs.set('cargo', filtroCargo)
    if (filtroCliente) qs.set('cliente', filtroCliente)
    if (filtroPrazoAte) qs.set('prazo_ate', filtroPrazoAte)

    const res = await fetch(`/api/tarefas?${qs.toString()}`)
    const json = await res.json()
    if (!res.ok) {
      setErro(json.error === 'sem_permissao' ? 'Sem permissão para ver tarefas da equipe.' : json.error || 'Erro')
      setTarefas([])
    } else {
      setTarefas((json.tarefas || []) as TaskRow[])
      setPodeVerTodas(!!json.permissoes?.podeVerTodas)
      setPodeAtribuir(!!json.permissoes?.podeAtribuir)
      if (json.error === 'migration_pendente') {
        setErro('Execute a migration de tasks no Supabase para ativar Tarefas.')
      }
    }
    setLoading(false)
  }, [visao, filtroResponsavel, filtroCargo, filtroCliente, filtroPrazoAte])

  useEffect(() => {
    carregar()
  }, [carregar])

  useEffect(() => {
    const taskId = searchParams.get('task')
    if (!taskId || tarefas.length === 0) return
    const t = tarefas.find((x) => x.id === taskId)
    if (t) setDetalhe(t)
  }, [searchParams, tarefas])

  const membroMap = useMemo(() => {
    const m = new Map<string, MembroUI>()
    for (const x of membros) m.set(x.id, x)
    return m
  }, [membros])

  const clienteMap = useMemo(() => {
    const m = new Map<string, string>()
    for (const c of clientes) m.set(c.id, c.name)
    return m
  }, [clientes])

  function abrirNova() {
    setForm({
      titulo: '',
      descricao: '',
      responsavel_id: userId || '',
      prioridade: 'normal',
      prazo: '',
      cliente_id: '',
      tipo_peticao: '',
      checklist: [],
    })
    setShowForm(true)
  }

  async function salvarNova() {
    if (!form.titulo.trim()) return
    setSalvando(true)
    const res = await fetch('/api/tarefas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        titulo: form.titulo,
        descricao: form.descricao || null,
        responsavel_id: form.responsavel_id || userId,
        prioridade: form.prioridade,
        prazo: form.prazo || null,
        cliente_id: form.cliente_id || null,
        tipo_peticao: form.tipo_peticao || null,
        checklist: form.checklist,
      }),
    })
    setSalvando(false)
    if (!res.ok) {
      const j = await res.json().catch(() => ({}))
      setErro(
        j.error === 'sem_permissao_atribuir'
          ? 'Você só pode criar tarefas para si mesmo.'
          : j.error || 'Falha ao criar'
      )
      return
    }
    setShowForm(false)
    await carregar()
  }

  async function atualizar(id: string, patch: Record<string, unknown>) {
    const prev = tarefas
    setTarefas((list) =>
      list.map((t) => (t.id === id ? ({ ...t, ...patch } as TaskRow) : t))
    )
    if (detalhe?.id === id) {
      setDetalhe((d) => (d ? ({ ...d, ...patch } as TaskRow) : d))
    }
    const res = await fetch(`/api/tarefas/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    if (!res.ok) {
      setTarefas(prev)
      const j = await res.json().catch(() => ({}))
      setErro(j.error || 'Falha ao atualizar')
      return
    }
    const j = await res.json()
    if (j.tarefa) {
      setTarefas((list) => list.map((t) => (t.id === j.tarefa.id ? j.tarefa : t)))
      if (detalhe?.id === j.tarefa.id) setDetalhe(j.tarefa)
    }
  }

  async function excluir(id: string) {
    if (!confirm('Excluir esta tarefa?')) return
    const res = await fetch(`/api/tarefas/${id}`, { method: 'DELETE' })
    if (!res.ok) {
      setErro('Não foi possível excluir')
      return
    }
    setDetalhe(null)
    setTarefas((list) => list.filter((t) => t.id !== id))
  }

  function moverStatus(t: TaskRow, status: TaskStatus) {
    if (t.status === status) return
    void atualizar(t.id, { status })
  }

  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const text = isLight ? '#1E1E1E' : '#fff'

  function CardTarefa({ t }: { t: TaskRow }) {
    const resp = membroMap.get(t.responsavel_id)
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => setDetalhe(t)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') setDetalhe(t)
        }}
        className="p-3 rounded-xl text-left w-full transition-colors"
        style={{
          background: isLight ? '#FFFFFF' : 'rgba(255,255,255,0.03)',
          border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)',
        }}
      >
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="text-sm font-semibold leading-snug" style={{ color: text }}>
            {t.titulo}
          </div>
          <span
            className="text-[9px] px-1.5 py-0.5 rounded-full font-bold shrink-0"
            style={{
              background: `${PRIORIDADE_COR[t.prioridade]}22`,
              color: PRIORIDADE_COR[t.prioridade],
            }}
          >
            {PRIORIDADE_ROTULO[t.prioridade]}
          </span>
        </div>
        {t.cliente_id && (
          <div className="text-[11px] mb-1 truncate" style={{ color: muted }}>
            {clienteMap.get(t.cliente_id) || 'Cliente'}
          </div>
        )}
        <div className="flex items-center justify-between gap-2 mt-2">
          <AvatarCargo membro={resp} isLight={isLight} />
          <PrazoBadge prazo={t.prazo} isLight={isLight} />
        </div>
        {t.checklist.length > 0 && (
          <div className="mt-2" onClick={(e) => e.stopPropagation()}>
            <TarefaChecklist
              items={t.checklist}
              isLight={isLight}
              onChange={(checklist) => void atualizar(t.id, { checklist })}
            />
          </div>
        )}
      </div>
    )
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="animate-spin" size={28} color="#D4AF37" />
      </div>
    )
  }

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto" style={{ background: isLight ? '#F8F8F8' : 'transparent' }}>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-black mb-1" style={{ color: text }}>
              <span className="text-gradient-gold">Tarefas</span>
            </h1>
            <p className="text-sm" style={{ color: muted }}>
              Organize o trabalho da equipe e acompanhe petições vinculadas
            </p>
          </div>
          <button type="button" onClick={abrirNova} className="btn-gold flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm">
            <Plus size={16} /> Nova tarefa
          </button>
        </div>
      </motion.div>

      {erro && (
        <div
          className="mb-4 px-3 py-2.5 rounded-xl text-sm"
          style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#EF4444' }}
        >
          {erro}
          <button type="button" className="ml-2 underline" onClick={() => setErro(null)}>
            ok
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div
          className="inline-flex rounded-xl p-1"
          style={{ background: isLight ? '#fff' : 'rgba(255,255,255,0.04)', border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)' }}
        >
          <button
            type="button"
            onClick={() => setVisao('minhas')}
            className="px-3 py-1.5 rounded-lg text-xs font-bold"
            style={{
              background: visao === 'minhas' ? 'rgba(212,175,55,0.2)' : 'transparent',
              color: visao === 'minhas' ? '#D4AF37' : muted,
            }}
          >
            Minhas tarefas
          </button>
          {podeVerTodas && (
            <button
              type="button"
              onClick={() => setVisao('equipe')}
              className="px-3 py-1.5 rounded-lg text-xs font-bold"
              style={{
                background: visao === 'equipe' ? 'rgba(212,175,55,0.2)' : 'transparent',
                color: visao === 'equipe' ? '#D4AF37' : muted,
              }}
            >
              Equipe
            </button>
          )}
        </div>

        <div
          className="inline-flex rounded-xl p-1"
          style={{ background: isLight ? '#fff' : 'rgba(255,255,255,0.04)', border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)' }}
        >
          <button
            type="button"
            onClick={() => setModo('quadro')}
            className="px-2.5 py-1.5 rounded-lg"
            style={{ color: modo === 'quadro' ? '#D4AF37' : muted }}
            aria-label="Quadro"
          >
            <Columns3 size={15} />
          </button>
          <button
            type="button"
            onClick={() => setModo('lista')}
            className="px-2.5 py-1.5 rounded-lg"
            style={{ color: modo === 'lista' ? '#D4AF37' : muted }}
            aria-label="Lista"
          >
            <List size={15} />
          </button>
        </div>
      </div>

      <GlassCard intensity={0.4} style={{ padding: 14, marginBottom: 16 }}>
        <div className="flex items-center gap-2 mb-2">
          <Filter size={14} color="#D4AF37" />
          <span className="text-xs font-bold" style={{ color: text }}>
            Filtros
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <select
            value={filtroResponsavel}
            onChange={(e) => setFiltroResponsavel(e.target.value)}
            className="text-xs rounded-lg px-2 py-2"
            style={{ background: isLight ? '#F8F8F8' : '#1a1a16', color: text, border: isLight ? '1px solid #EDEDED' : '1px solid #333' }}
          >
            <option value="">Responsável</option>
            {membros.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <select
            value={filtroCargo}
            onChange={(e) => setFiltroCargo(e.target.value)}
            className="text-xs rounded-lg px-2 py-2"
            style={{ background: isLight ? '#F8F8F8' : '#1a1a16', color: text, border: isLight ? '1px solid #EDEDED' : '1px solid #333' }}
          >
            <option value="">Cargo</option>
            {cargos.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
          <select
            value={filtroCliente}
            onChange={(e) => setFiltroCliente(e.target.value)}
            className="text-xs rounded-lg px-2 py-2"
            style={{ background: isLight ? '#F8F8F8' : '#1a1a16', color: text, border: isLight ? '1px solid #EDEDED' : '1px solid #333' }}
          >
            <option value="">Cliente</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={filtroPrazoAte}
            onChange={(e) => setFiltroPrazoAte(e.target.value)}
            className="text-xs rounded-lg px-2 py-2"
            style={{ background: isLight ? '#F8F8F8' : '#1a1a16', color: text, border: isLight ? '1px solid #EDEDED' : '1px solid #333' }}
            title="Prazo até"
          />
        </div>
      </GlassCard>

      {!officeId ? (
        <GlassCard style={{ padding: 32, textAlign: 'center' }}>
          <CheckSquare size={32} color="#666" className="mx-auto mb-3" />
          <p style={{ color: muted }}>Crie ou entre em um escritório para gerenciar tarefas.</p>
        </GlassCard>
      ) : modo === 'quadro' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {TASK_STATUS.map((st) => {
            const col = tarefas.filter((t) => t.status === st)
            return (
              <div key={st}>
                <div className="flex items-center gap-2 mb-3 px-1">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ background: STATUS_COR[st] }}
                  />
                  <span className="text-xs font-bold uppercase tracking-wide" style={{ color: muted }}>
                    {STATUS_ROTULO[st]}
                  </span>
                  <span className="text-[10px] font-bold" style={{ color: STATUS_COR[st] }}>
                    {col.length}
                  </span>
                </div>
                <div
                  className="space-y-2 min-h-[120px] rounded-2xl p-2"
                  style={{
                    background: isLight ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.015)',
                    border: `1px dashed ${STATUS_COR[st]}33`,
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    const id = e.dataTransfer.getData('text/task-id')
                    const t = tarefas.find((x) => x.id === id)
                    if (t) moverStatus(t, st)
                  }}
                >
                  {col.map((t) => (
                    <div
                      key={t.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/task-id', t.id)}
                    >
                      <CardTarefa t={t} />
                    </div>
                  ))}
                  {col.length === 0 && (
                    <p className="text-[11px] text-center py-6" style={{ color: muted }}>
                      Vazio
                    </p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <GlassCard intensity={0.5} style={{ padding: 8 }}>
          <div className="space-y-1">
            {tarefas.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center gap-3 px-3 py-3 rounded-xl cursor-pointer"
                style={{ background: isLight ? '#fff' : 'rgba(255,255,255,0.02)' }}
                onClick={() => setDetalhe(t)}
              >
                <span
                  className="text-[9px] px-2 py-0.5 rounded-full font-bold"
                  style={{ background: `${STATUS_COR[t.status]}22`, color: STATUS_COR[t.status] }}
                >
                  {STATUS_ROTULO[t.status]}
                </span>
                <div className="flex-1 min-w-0 text-sm font-medium truncate" style={{ color: text }}>
                  {t.titulo}
                </div>
                <AvatarCargo membro={membroMap.get(t.responsavel_id)} isLight={isLight} />
                <PrazoBadge prazo={t.prazo} isLight={isLight} />
              </div>
            ))}
            {tarefas.length === 0 && (
              <p className="text-sm text-center py-10" style={{ color: muted }}>
                Nenhuma tarefa nesta visão
              </p>
            )}
          </div>
        </GlassCard>
      )}

      {/* Modal nova tarefa */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
          <div
            className="w-full max-w-lg rounded-2xl p-5 max-h-[90vh] overflow-y-auto"
            style={{ background: isLight ? '#fff' : '#141410', border: '1px solid rgba(212,175,55,0.25)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold" style={{ color: text }}>
                Nova tarefa
              </h2>
              <button type="button" onClick={() => setShowForm(false)} aria-label="Fechar">
                <X size={18} color={muted} />
              </button>
            </div>
            <div className="space-y-3">
              <input
                placeholder="Título *"
                value={form.titulo}
                onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
                className="w-full rounded-xl px-3 py-2.5 text-sm"
                style={{ background: isLight ? '#F8F8F8' : '#1a1a16', color: text, border: isLight ? '1px solid #EDEDED' : '1px solid #333' }}
              />
              <textarea
                placeholder="Descrição"
                value={form.descricao}
                onChange={(e) => setForm((f) => ({ ...f, descricao: e.target.value }))}
                rows={3}
                className="w-full rounded-xl px-3 py-2.5 text-sm"
                style={{ background: isLight ? '#F8F8F8' : '#1a1a16', color: text, border: isLight ? '1px solid #EDEDED' : '1px solid #333' }}
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={form.responsavel_id}
                  onChange={(e) => setForm((f) => ({ ...f, responsavel_id: e.target.value }))}
                  disabled={!podeAtribuir}
                  className="text-sm rounded-xl px-3 py-2"
                  style={{ background: isLight ? '#F8F8F8' : '#1a1a16', color: text, border: isLight ? '1px solid #EDEDED' : '1px solid #333' }}
                >
                  {(podeAtribuir ? membros : membros.filter((m) => m.id === userId)).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <select
                  value={form.prioridade}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, prioridade: e.target.value as TaskPrioridade }))
                  }
                  className="text-sm rounded-xl px-3 py-2"
                  style={{ background: isLight ? '#F8F8F8' : '#1a1a16', color: text, border: isLight ? '1px solid #EDEDED' : '1px solid #333' }}
                >
                  {TASK_PRIORIDADES.map((p) => (
                    <option key={p} value={p}>
                      {PRIORIDADE_ROTULO[p]}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="date"
                value={form.prazo}
                onChange={(e) => setForm((f) => ({ ...f, prazo: e.target.value }))}
                className="w-full text-sm rounded-xl px-3 py-2"
                style={{ background: isLight ? '#F8F8F8' : '#1a1a16', color: text, border: isLight ? '1px solid #EDEDED' : '1px solid #333' }}
              />
              <select
                value={form.cliente_id}
                onChange={(e) => setForm((f) => ({ ...f, cliente_id: e.target.value }))}
                className="w-full text-sm rounded-xl px-3 py-2"
                style={{ background: isLight ? '#F8F8F8' : '#1a1a16', color: text, border: isLight ? '1px solid #EDEDED' : '1px solid #333' }}
              >
                <option value="">Cliente (opcional)</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={form.tipo_peticao}
                onChange={(e) => setForm((f) => ({ ...f, tipo_peticao: e.target.value }))}
                className="w-full text-sm rounded-xl px-3 py-2"
                style={{ background: isLight ? '#F8F8F8' : '#1a1a16', color: text, border: isLight ? '1px solid #EDEDED' : '1px solid #333' }}
              >
                <option value="">Tipo de petição / agente (opcional)</option>
                {AGENTES.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.nome}
                  </option>
                ))}
              </select>
              <div>
                <div className="text-xs font-semibold mb-1" style={{ color: muted }}>
                  Checklist
                </div>
                <TarefaChecklist
                  items={form.checklist}
                  isLight={isLight}
                  onChange={(checklist) => setForm((f) => ({ ...f, checklist }))}
                />
                {form.cliente_id && form.tipo_peticao && (
                  <button
                    type="button"
                    className="text-[11px] mt-1"
                    style={{ color: '#D4AF37' }}
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        checklist: f.checklist.some((i) =>
                          i.texto.toLowerCase().includes('gerar peti')
                        )
                          ? f.checklist
                          : [...f.checklist, novoChecklistItem('Gerar petição')],
                      }))
                    }
                  >
                    + Incluir “Gerar petição”
                  </button>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded-xl text-sm"
                style={{ color: muted }}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={salvando || !form.titulo.trim()}
                onClick={() => void salvarNova()}
                className="btn-gold px-4 py-2 rounded-xl text-sm"
              >
                {salvando ? 'Salvando…' : 'Criar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detalhe */}
      {detalhe && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
          <div
            className="w-full max-w-md rounded-2xl p-5 max-h-[90vh] overflow-y-auto"
            style={{ background: isLight ? '#fff' : '#141410', border: '1px solid rgba(212,175,55,0.25)' }}
          >
            <div className="flex items-start justify-between gap-2 mb-3">
              <h2 className="text-lg font-bold" style={{ color: text }}>
                {detalhe.titulo}
              </h2>
              <button type="button" onClick={() => setDetalhe(null)} aria-label="Fechar">
                <X size={18} color={muted} />
              </button>
            </div>
            {detalhe.descricao && (
              <p className="text-sm mb-3 whitespace-pre-wrap" style={{ color: muted }}>
                {detalhe.descricao}
              </p>
            )}
            <div className="mb-3">
              <AvatarCargo membro={membroMap.get(detalhe.responsavel_id)} isLight={isLight} />
            </div>
            <div className="flex flex-wrap gap-2 mb-3">
              {TASK_STATUS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => void atualizar(detalhe.id, { status: st })}
                  className="text-[10px] px-2.5 py-1 rounded-full font-bold"
                  style={{
                    background: detalhe.status === st ? `${STATUS_COR[st]}33` : 'transparent',
                    color: STATUS_COR[st],
                    border: `1px solid ${STATUS_COR[st]}55`,
                  }}
                >
                  {STATUS_ROTULO[st]}
                </button>
              ))}
            </div>
            <PrazoBadge prazo={detalhe.prazo} isLight={isLight} />
            {detalhe.cliente_id && (
              <div className="text-xs mt-2" style={{ color: muted }}>
                Cliente: {clienteMap.get(detalhe.cliente_id) || detalhe.cliente_id}
              </div>
            )}
            {detalhe.tipo_peticao && (
              <div className="text-xs mt-1" style={{ color: muted }}>
                Agente: {AGENTES.find((a) => a.key === detalhe.tipo_peticao)?.nome || detalhe.tipo_peticao}
              </div>
            )}
            {detalhe.document_id && (
              <a
                href={`/documentos?id=${detalhe.document_id}`}
                className="text-xs mt-2 inline-block"
                style={{ color: '#D4AF37' }}
              >
                Ver documento gerado
              </a>
            )}
            <TarefaChecklist
              items={detalhe.checklist}
              isLight={isLight}
              onChange={(checklist) => void atualizar(detalhe.id, { checklist })}
            />
            <div className="flex justify-end mt-4">
              <button
                type="button"
                onClick={() => void excluir(detalhe.id)}
                className="flex items-center gap-1 text-xs"
                style={{ color: '#EF4444' }}
              >
                <Trash2 size={14} /> Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
