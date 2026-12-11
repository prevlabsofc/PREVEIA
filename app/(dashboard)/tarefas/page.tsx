'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useSearchParams } from 'next/navigation'
import { TabTransition } from '@/components/motion/TabTransition'
import { FadeUp } from '@/components/motion/Stagger'
import {
  Briefcase,
  Calendar,
  CircleDot,
  Clock,
  Columns3,
  FileText,
  Filter,
  FolderPlus,
  List,
  Loader2,
  Phone,
  Plus,
  Scale,
  Send,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { TarefaChecklist } from '@/components/tarefas/TarefaChecklist'
import { MembroMultiSelect, type MembroOpt } from '@/components/tarefas/MembroMultiSelect'
import {
  IconesPrivacidade,
  TarefaDetalhePanel,
  TemposCard,
} from '@/components/tarefas/TarefaDetalhePanel'
import { useMembroPerfil } from '@/components/equipe/MembroPerfilProvider'
import { useOfficeScope } from '@/components/office/OfficeProvider'
import {
  PRIORIDADE_COR,
  PRIORIDADE_ROTULO,
  STATUS_COR,
  STATUS_ROTULO,
  TASK_PRIORIDADES,
  TASK_STATUS,
  TASK_TIPOS,
  TIPO_TAREFA_ROTULO,
  TIPO_TAREFA_VISUAL,
  diasAtePrazo,
  novoChecklistItem,
  type TaskChecklistItem,
  type TaskPrioridade,
  type TaskRow,
  type TaskStatus,
  type TaskTipo,
} from '@/lib/tasks'
import { carregarMembrosEscritorio } from '@/lib/equipe'
import { listarCargosEscritorio, type OfficeRoleRow } from '@/lib/permissions/office-roles'
import { GRUPOS_AGENTES } from '@/lib/agentes/catalogo'
import { rotuloCargo } from '@/lib/permissions/cargos'
import { ListScopeSelector } from '@/components/office/ListScopeSelector'
import { OfficeBadge } from '@/components/office/OfficeBadge'
import {
  listScopeOfficeIds,
  readListScope,
  rotuloEscritorio,
  writeListScope,
  type ListScopeMode,
} from '@/lib/office-scope'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

type ClienteOpt = { id: string; name: string }
type Visao = 'minhas' | 'equipe'
type Modo = 'lista' | 'quadro'

const AGENTES = GRUPOS_AGENTES.flatMap((g) =>
  g.agentes.map((a) => ({ key: a.key, nome: a.nome }))
)

const TIPO_ICONS: Record<string, LucideIcon> = {
  FileText,
  Phone,
  Users,
  Send,
  Clock,
  FolderPlus,
  Scale,
  Briefcase,
  CircleDot,
}

function iniciais(nome: string | null | undefined) {
  if (!nome?.trim()) return '?'
  return nome
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

function TipoBadge({ tipo }: { tipo: TaskTipo }) {
  const vis = TIPO_TAREFA_VISUAL[tipo] || TIPO_TAREFA_VISUAL.outro
  const Icon = TIPO_ICONS[vis.icon] || CircleDot
  return (
    <span
      className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full"
      style={{ background: `${vis.cor}22`, color: vis.cor }}
    >
      <Icon size={11} />
      {TIPO_TAREFA_ROTULO[tipo]}
    </span>
  )
}

function AvatarCargo({
  membro,
  isLight,
  onOpen,
  comoEu,
}: {
  membro?: MembroOpt | null
  isLight: boolean
  onOpen?: () => void
  /** Exibe "Eu" no lugar do nome (mantém cargo real). */
  comoEu?: boolean
}) {
  const cor = membro?.roleCor || '#D4AF37'
  const label =
    membro?.roleNome ||
    (membro?.cargo ? rotuloCargo(membro.cargo) : null) ||
    'Membro'
  const nomeExibir = comoEu ? 'Eu' : membro?.name || '—'
  const inner = (
    <>
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
        style={{ background: `linear-gradient(135deg, ${cor}, #B8941F)`, color: '#000' }}
        title={membro?.name || ''}
      >
        {iniciais(comoEu ? 'Eu' : membro?.name)}
      </div>
      <div className="min-w-0">
        <div
          className="text-xs font-semibold truncate"
          style={{ color: isLight ? '#1E1E1E' : '#fff' }}
        >
          {nomeExibir}
        </div>
        <span
          className="inline-block text-[9px] px-1.5 py-0.5 rounded-full font-bold"
          style={{ background: `${cor}22`, color: cor }}
        >
          {label}
        </span>
      </div>
    </>
  )
  if (!onOpen || !membro?.id) {
    return <div className="flex items-center gap-2 min-w-0">{inner}</div>
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onOpen()
      }}
      className="flex items-center gap-2 min-w-0 cursor-pointer hover:opacity-80 text-left"
      style={{ background: 'transparent', border: 'none', padding: 0 }}
      title="Ver perfil"
    >
      {inner}
    </button>
  )
}

function AvataresResponsaveis({
  ids,
  membroMap,
  isLight,
  onOpen,
  euMesmoId,
}: {
  ids: string[]
  membroMap: Map<string, MembroOpt>
  isLight: boolean
  onOpen: (id: string) => void
  euMesmoId?: string | null
}) {
  const list = ids.length ? ids : []
  if (list.length === 0) return null
  if (list.length === 1) {
    return (
      <AvatarCargo
        membro={membroMap.get(list[0])}
        isLight={isLight}
        onOpen={() => onOpen(list[0])}
        comoEu={!!euMesmoId && list[0] === euMesmoId}
      />
    )
  }
  return (
    <div className="flex items-center gap-1">
      {list.slice(0, 4).map((id) => {
        const m = membroMap.get(id)
        const cor = m?.roleCor || '#D4AF37'
        return (
          <button
            key={id}
            type="button"
            title={m?.name || ''}
            onClick={(e) => {
              e.stopPropagation()
              onOpen(id)
            }}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[9px] font-bold cursor-pointer hover:opacity-80 -ml-1 first:ml-0 border-2"
            style={{
              background: `linear-gradient(135deg, ${cor}, #B8941F)`,
              color: '#000',
              borderColor: isLight ? '#fff' : '#141410',
            }}
          >
            {iniciais(m?.name)}
          </button>
        )
      })}
      {list.length > 4 && (
        <span className="text-[10px] ml-1" style={{ color: isLight ? '#5E5E5E' : '#9ca3af' }}>
          +{list.length - 4}
        </span>
      )}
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
  const { openMemberProfile } = useMembroPerfil()
  const [isLight, setIsLight] = useState(false)
  const [loading, setLoading] = useState(true)
  const [tarefas, setTarefas] = useState<TaskRow[]>([])
  const [visao, setVisao] = useState<Visao>('minhas')
  const [modo, setModo] = useState<Modo>('quadro')
  const [membros, setMembros] = useState<MembroOpt[]>([])
  const [cargos, setCargos] = useState<OfficeRoleRow[]>([])
  const [clientes, setClientes] = useState<ClienteOpt[]>([])
  const [userId, setUserId] = useState<string | null>(null)
  const [officeId, setOfficeId] = useState<string | null>(null)
  const [podeVerTodas, setPodeVerTodas] = useState(false)
  const [podeAtribuir, setPodeAtribuir] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [dicaEscritorio, setDicaEscritorio] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [detalhe, setDetalhe] = useState<TaskRow | null>(null)

  const [filtroResponsavel, setFiltroResponsavel] = useState('')
  const [filtroCargo, setFiltroCargo] = useState('')
  const [filtroCliente, setFiltroCliente] = useState('')
  const [filtroPrazoAte, setFiltroPrazoAte] = useState('')
  const [filtroTipo, setFiltroTipo] = useState('')

  const [meuRoleNome, setMeuRoleNome] = useState<string | null>(null)
  const [meuRoleCor, setMeuRoleCor] = useState<string | null>(null)
  const [isDono, setIsDono] = useState(false)

  const [form, setForm] = useState({
    titulo: '',
    descricao: '',
    responsavel_ids: [] as string[],
    observador_ids: [] as string[],
    prioridade: 'normal' as TaskPrioridade,
    prazo: '',
    cliente_id: '',
    tipo_tarefa: 'outro' as TaskTipo,
    tipo_peticao: '',
    checklist: [] as TaskChecklistItem[],
    ocultar_criador: false,
    visibilidade: 'equipe' as 'equipe' | 'responsavel',
  })

  const {
    selectedOfficeId,
    currentOffice,
    loading: officeLoading,
    accessible,
  } = useOfficeScope()
  const [listScope, setListScope] = useState<ListScopeMode>('current')

  useEffect(() => {
    setListScope(readListScope())
  }, [])

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const carregar = useCallback(async () => {
    if (officeLoading) return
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

    const scope = listScopeOfficeIds(listScope, selectedOfficeId, accessible)
    const oid =
      scope.isAllMode
        ? scope.officeIds[0] || null
        : scope.officeIds[0] ||
          currentOffice?.id ||
          accessible[0]?.id ||
          me?.office_id ||
          null
    const scopeOfficeIds = scope.officeIds.length > 0 ? scope.officeIds : oid ? [oid] : []

    setOfficeId(oid)
    setDicaEscritorio(scopeOfficeIds.length === 0 && accessible.length === 0)

    let membrosUI: MembroOpt[] = []
    if (scopeOfficeIds.length > 0) {
      const time = await carregarMembrosEscritorio(supabase, user.id, scopeOfficeIds)
      const { data: memIds } = await supabase
        .from('office_members')
        .select('lawyer_id, role_id, role')
        .in('office_id', scopeOfficeIds)

      const lawyerIds = [
        ...new Set([
          ...(memIds || []).map((m) => m.lawyer_id as string),
          ...time.map((t) => t.id),
        ]),
      ]

      const { data: lawyersExtra } = await supabase
        .from('lawyers')
        .select('id, name, cargo')
        .in('id', lawyerIds.length ? lawyerIds : [user.id])

      const roles = oid ? await listarCargosEscritorio(supabase, oid) : []
      setCargos(roles)

      const roleByLawyer = new Map<string, string>()
      const officeRoleByLawyer = new Map<string, string>()
      for (const m of memIds || []) {
        if (m.role_id) roleByLawyer.set(m.lawyer_id, m.role_id)
        if (m.role) officeRoleByLawyer.set(m.lawyer_id, m.role as string)
      }
      const roleMap = new Map(roles.map((r) => [r.id, r]))

      membrosUI = (lawyersExtra || []).map((m) => {
        const rid = roleByLawyer.get(m.id)
        const role = rid ? roleMap.get(rid) : undefined
        const isDonoMem = officeRoleByLawyer.get(m.id) === 'dono'
        return {
          id: m.id,
          name: m.name,
          cargo: m.cargo ?? null,
          roleNome: role?.nome || (isDonoMem ? 'CEO / Dono' : null),
          roleCor: role?.cor || (isDonoMem ? '#D4AF37' : null),
        }
      })

      // Garante o usuário atual na lista
      if (!membrosUI.some((m) => m.id === user.id)) {
        const rid = roleByLawyer.get(user.id)
        const role = rid ? roleMap.get(rid) : undefined
        const isDonoMem = officeRoleByLawyer.get(user.id) === 'dono'
        membrosUI.unshift({
          id: user.id,
          name: me?.name || 'Eu',
          cargo: me?.cargo || null,
          roleNome: role?.nome || (isDonoMem ? 'CEO / Dono' : null),
          roleCor: role?.cor || '#D4AF37',
        })
      }
    } else {
      membrosUI = [
        {
          id: user.id,
          name: me?.name || 'Eu',
          cargo: me?.cargo || null,
        },
      ]
      setCargos([])
      setPodeAtribuir(false)
      setPodeVerTodas(false)
      setIsDono(false)
      setMeuRoleNome(null)
    }
    setMembros(membrosUI)

    const memberIds = membrosUI.map((m) => m.id)
    const { data: cli } = await supabase
      .from('clients')
      .select('id, name')
      .in('lawyer_id', memberIds.length ? memberIds : [user.id])
      .order('name')
    setClientes((cli as ClienteOpt[]) || [])

    const qs = new URLSearchParams()
    qs.set('visao', scopeOfficeIds.length && visao === 'equipe' ? 'equipe' : 'minhas')
    if (scope.isAllMode && scopeOfficeIds.length > 1) {
      qs.set('office_ids', scopeOfficeIds.join(','))
    } else if (oid) {
      qs.set('office_id', oid)
    }
    if (filtroResponsavel) qs.set('responsavel', filtroResponsavel)
    if (filtroCargo) qs.set('cargo', filtroCargo)
    if (filtroCliente) qs.set('cliente', filtroCliente)
    if (filtroPrazoAte) qs.set('prazo_ate', filtroPrazoAte)
    if (filtroTipo) qs.set('tipo', filtroTipo)

    const res = await fetch(`/api/tarefas?${qs.toString()}`)
    const json = await res.json()
    if (!res.ok) {
      setErro(
        json.error === 'sem_permissao'
          ? 'Sem permissão para ver tarefas da equipe.'
          : json.error || 'Erro'
      )
      setTarefas([])
    } else {
      setTarefas((json.tarefas || []) as TaskRow[])
      if (oid) {
        setPodeVerTodas(!!json.permissoes?.podeVerTodas)
        setPodeAtribuir(!!json.permissoes?.podeAtribuir)
        setIsDono(!!json.permissoes?.isDono)
        setMeuRoleNome(
          json.permissoes?.roleNome ||
            (json.permissoes?.isDono ? 'CEO / Dono' : null)
        )
        setMeuRoleCor(json.permissoes?.roleCor || '#D4AF37')
        // Atualiza cargo do usuário atual na lista de membros
        setMembros((list) =>
          list.map((m) =>
            m.id === user.id
              ? {
                  ...m,
                  roleNome:
                    json.permissoes?.roleNome ||
                    (json.permissoes?.isDono ? 'CEO / Dono' : m.roleNome),
                  roleCor: json.permissoes?.roleCor || m.roleCor || '#D4AF37',
                }
              : m
          )
        )
      }
      if (json.error === 'migration_pendente') {
        setErro('Execute a migration de tasks no Supabase para ativar Tarefas.')
      }
    }
    setLoading(false)
  }, [
    visao,
    filtroResponsavel,
    filtroCargo,
    filtroCliente,
    filtroPrazoAte,
    filtroTipo,
    selectedOfficeId,
    currentOffice?.id,
    accessible,
    officeLoading,
    listScope,
  ])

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
    const m = new Map<string, MembroOpt>()
    for (const x of membros) m.set(x.id, x)
    return m
  }, [membros])

  const clienteMap = useMemo(() => {
    const m = new Map<string, string>()
    for (const c of clientes) m.set(c.id, c.name)
    return m
  }, [clientes])

  const fieldStyle = {
    background: isLight ? '#F8F8F8' : '#1a1a16',
    color: isLight ? '#1E1E1E' : '#fff',
    border: isLight ? '1px solid #EDEDED' : '1px solid #333',
  }

  const officeQuery = officeId ? `office_id=${encodeURIComponent(officeId)}` : ''

  function abrirNova() {
    setForm({
      titulo: '',
      descricao: '',
      responsavel_ids: userId ? [userId] : [],
      observador_ids: [],
      prioridade: 'normal',
      prazo: '',
      cliente_id: '',
      tipo_tarefa: 'outro',
      tipo_peticao: '',
      checklist: [],
      ocultar_criador: false,
      visibilidade: 'equipe',
    })
    setShowForm(true)
  }

  async function salvarNova() {
    if (!form.titulo.trim()) return
    setSalvando(true)
    const res = await fetch(`/api/tarefas${officeQuery ? `?${officeQuery}` : ''}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(officeId ? { 'x-office-id': officeId } : {}),
      },
      body: JSON.stringify({
        titulo: form.titulo,
        descricao: form.descricao || null,
        responsavel_ids: form.responsavel_ids.length
          ? form.responsavel_ids
          : userId
            ? [userId]
            : [],
        observador_ids: form.observador_ids,
        prioridade: form.prioridade,
        prazo: form.prazo || null,
        cliente_id: form.cliente_id || null,
        tipo_tarefa: form.tipo_tarefa,
        tipo_peticao: form.tipo_tarefa === 'peticao' ? form.tipo_peticao || null : null,
        checklist: form.checklist,
        ocultar_criador: form.ocultar_criador,
        visibilidade: form.visibilidade,
        office_id: officeId,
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
    const optimistic = { ...patch }
    delete optimistic.delegar
    setTarefas((list) =>
      list.map((t) => (t.id === id ? ({ ...t, ...optimistic } as TaskRow) : t))
    )
    if (detalhe?.id === id) {
      setDetalhe((d) => (d ? ({ ...d, ...optimistic } as TaskRow) : d))
    }
    const res = await fetch(`/api/tarefas/${id}${officeQuery ? `?${officeQuery}` : ''}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(officeId ? { 'x-office-id': officeId } : {}),
      },
      body: JSON.stringify({ ...patch, office_id: officeId }),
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
    const res = await fetch(`/api/tarefas/${id}${officeQuery ? `?${officeQuery}` : ''}`, {
      method: 'DELETE',
      headers: officeId ? { 'x-office-id': officeId } : undefined,
    })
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
    const ids = t.responsavel_ids?.length ? t.responsavel_ids : [t.responsavel_id]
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
          borderLeft: `3px solid ${TIPO_TAREFA_VISUAL[t.tipo_tarefa]?.cor || '#94A3B8'}`,
        }}
      >
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="text-sm font-semibold leading-snug" style={{ color: text }}>
            {t.titulo}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <IconesPrivacidade t={t} />
            <span
              className="text-[9px] px-1.5 py-0.5 rounded-full font-bold"
              style={{
                background: `${PRIORIDADE_COR[t.prioridade]}22`,
                color: PRIORIDADE_COR[t.prioridade],
              }}
            >
              {PRIORIDADE_ROTULO[t.prioridade]}
            </span>
          </div>
        </div>
        <div className="mb-1.5">
          <TipoBadge tipo={t.tipo_tarefa} />
        </div>
        {t.cliente_id && (
          <div className="text-[11px] mb-1 truncate" style={{ color: muted }}>
            {clienteMap.get(t.cliente_id) || 'Cliente'}
          </div>
        )}
        {listScope === 'all' && (
          <div className="mb-1.5">
            <OfficeBadge
              label={rotuloEscritorio(t.office_id, accessible)}
              isPersonal={!t.office_id}
              isLight={isLight}
              compact
            />
          </div>
        )}
        <div className="flex items-center justify-between gap-2 mt-2">
          <AvataresResponsaveis
            ids={ids}
            membroMap={membroMap}
            isLight={isLight}
            onOpen={openMemberProfile}
            euMesmoId={userId}
          />
          <PrazoBadge prazo={t.prazo} isLight={isLight} />
        </div>
        <TemposCard t={t} muted={muted} />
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

  if (loading || officeLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="animate-spin" size={28} color="#D4AF37" />
      </div>
    )
  }

  return (
    <div className="p-6 w-full max-w-none" style={{ background: isLight ? '#F8F8F8' : 'transparent' }}>
      <FadeUp index={0} className="mb-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-black mb-1" style={{ color: text }}>
              <span className="text-gradient-gold">Tarefas</span>
            </h1>
            <p className="text-sm" style={{ color: muted }}>
              {officeId
                ? `Organize o trabalho da equipe${currentOffice?.nome ? ` · ${currentOffice.nome}` : ''}`
                : 'Suas tarefas pessoais'}
            </p>
            {officeId && userId && (
              <div className="mt-2">
                <AvatarCargo
                  membro={{
                    id: userId,
                    name: membros.find((m) => m.id === userId)?.name || 'Eu',
                    roleNome: meuRoleNome || membros.find((m) => m.id === userId)?.roleNome,
                    roleCor: meuRoleCor || membros.find((m) => m.id === userId)?.roleCor,
                  }}
                  isLight={isLight}
                  onOpen={() => openMemberProfile(userId)}
                />
              </div>
            )}
          </div>
          <button type="button" onClick={abrirNova} className="btn-gold flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm">
            <Plus size={16} /> Nova tarefa
          </button>
        </div>
      </FadeUp>

      {dicaEscritorio && (
        <p className="text-xs mb-4 px-1" style={{ color: muted }}>
          Crie ou entre num escritório pra atribuir tarefas à equipe.
        </p>
      )}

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
          {podeVerTodas && officeId && (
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

        {visao === 'equipe' && accessible.length >= 1 && (
          <ListScopeSelector
            value={listScope}
            onChange={(mode) => {
              setListScope(mode)
              writeListScope(mode)
            }}
            isLight={isLight}
          />
        )}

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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          <select
            value={filtroTipo}
            onChange={(e) => setFiltroTipo(e.target.value)}
            className="text-xs rounded-lg px-2 py-2"
            style={fieldStyle}
          >
            <option value="">Tipo</option>
            {TASK_TIPOS.map((t) => (
              <option key={t} value={t}>
                {TIPO_TAREFA_ROTULO[t]}
              </option>
            ))}
          </select>
          <select
            value={filtroResponsavel}
            onChange={(e) => setFiltroResponsavel(e.target.value)}
            className="text-xs rounded-lg px-2 py-2"
            style={fieldStyle}
          >
            <option value="">Responsável</option>
            {membros.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          {officeId && (
            <select
              value={filtroCargo}
              onChange={(e) => setFiltroCargo(e.target.value)}
              className="text-xs rounded-lg px-2 py-2"
              style={fieldStyle}
            >
              <option value="">Cargo</option>
              {cargos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          )}
          <select
            value={filtroCliente}
            onChange={(e) => setFiltroCliente(e.target.value)}
            className="text-xs rounded-lg px-2 py-2"
            style={fieldStyle}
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
            style={fieldStyle}
            title="Prazo até"
          />
        </div>
      </GlassCard>

      <TabTransition tabKey={`${visao}-${modo}`}>
      {modo === 'quadro' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {TASK_STATUS.map((st) => {
            const col = tarefas.filter((t) => t.status === st)
            return (
              <div key={st}>
                <div className="flex items-center gap-2 mb-3 px-1">
                  <span className="w-2 h-2 rounded-full" style={{ background: STATUS_COR[st] }} />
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
        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))' }}>
          {tarefas.map((t) => {
            const ids = t.responsavel_ids?.length ? t.responsavel_ids : [t.responsavel_id]
            return (
              <div
                key={t.id}
                className="flex flex-col gap-3 px-4 py-3 rounded-2xl cursor-pointer"
                style={{
                  background: isLight ? '#fff' : 'rgba(255,255,255,0.02)',
                  border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)',
                }}
                onClick={() => setDetalhe(t)}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="text-[9px] px-2 py-0.5 rounded-full font-bold"
                    style={{ background: `${STATUS_COR[t.status]}22`, color: STATUS_COR[t.status] }}
                  >
                    {STATUS_ROTULO[t.status]}
                  </span>
                  <TipoBadge tipo={t.tipo_tarefa} />
                  <IconesPrivacidade t={t} />
                </div>
                <div className="text-sm font-medium line-clamp-2" style={{ color: text }}>
                  {t.titulo}
                </div>
                <TemposCard t={t} muted={muted} />
                <div className="flex items-center justify-between gap-2 mt-auto">
                  <AvataresResponsaveis
                    ids={ids}
                    membroMap={membroMap}
                    isLight={isLight}
                    onOpen={openMemberProfile}
                    euMesmoId={userId}
                  />
                  <PrazoBadge prazo={t.prazo} isLight={isLight} />
                </div>
              </div>
            )
          })}
          {tarefas.length === 0 && (
            <p className="text-sm text-center py-10 col-span-full" style={{ color: muted }}>
              Nenhuma tarefa nesta visão
            </p>
          )}
        </div>
      )}
      </TabTransition>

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
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: muted }}>
                  Título *
                </label>
                <input
                  placeholder="Título"
                  value={form.titulo}
                  onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
                  className="w-full rounded-xl px-3 py-2.5 text-sm"
                  style={fieldStyle}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: muted }}>
                  Descrição
                </label>
                <textarea
                  placeholder="Descrição"
                  value={form.descricao}
                  onChange={(e) => setForm((f) => ({ ...f, descricao: e.target.value }))}
                  rows={3}
                  className="w-full rounded-xl px-3 py-2.5 text-sm"
                  style={fieldStyle}
                />
              </div>

              <MembroMultiSelect
                label="Responsável"
                membros={membros}
                selected={form.responsavel_ids}
                onChange={(ids) => setForm((f) => ({ ...f, responsavel_ids: ids }))}
                isLight={isLight}
                euMesmoId={userId}
                soEu={!podeAtribuir || !officeId}
              />

              {podeAtribuir && officeId && (
                <MembroMultiSelect
                  label="Acompanhar (opcional)"
                  membros={membros.filter((m) => !form.responsavel_ids.includes(m.id))}
                  selected={form.observador_ids}
                  onChange={(ids) => setForm((f) => ({ ...f, observador_ids: ids }))}
                  isLight={isLight}
                  euMesmoId={userId}
                  placeholder="Buscar observador…"
                />
              )}

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: muted }}>
                  Tipo de tarefa
                </label>
                <select
                  value={form.tipo_tarefa}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      tipo_tarefa: e.target.value as TaskTipo,
                      tipo_peticao: e.target.value === 'peticao' ? f.tipo_peticao : '',
                    }))
                  }
                  className="w-full text-sm rounded-xl px-3 py-2"
                  style={fieldStyle}
                >
                  {TASK_TIPOS.map((t) => (
                    <option key={t} value={t}>
                      {TIPO_TAREFA_ROTULO[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: muted }}>
                    Prioridade
                  </label>
                  <select
                    value={form.prioridade}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, prioridade: e.target.value as TaskPrioridade }))
                    }
                    className="w-full text-sm rounded-xl px-3 py-2"
                    style={fieldStyle}
                  >
                    {TASK_PRIORIDADES.map((p) => (
                      <option key={p} value={p}>
                        {PRIORIDADE_ROTULO[p]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: muted }}>
                    Prazo
                  </label>
                  <input
                    type="date"
                    value={form.prazo}
                    onChange={(e) => setForm((f) => ({ ...f, prazo: e.target.value }))}
                    className="w-full text-sm rounded-xl px-3 py-2"
                    style={fieldStyle}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: muted }}>
                  Cliente (opcional)
                </label>
                <select
                  value={form.cliente_id}
                  onChange={(e) => setForm((f) => ({ ...f, cliente_id: e.target.value }))}
                  className="w-full text-sm rounded-xl px-3 py-2"
                  style={fieldStyle}
                >
                  <option value="">Nenhum</option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {form.tipo_tarefa === 'peticao' && (
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: muted }}>
                    Tipo de petição / agente
                  </label>
                  <select
                    value={form.tipo_peticao}
                    onChange={(e) => setForm((f) => ({ ...f, tipo_peticao: e.target.value }))}
                    className="w-full text-sm rounded-xl px-3 py-2"
                    style={fieldStyle}
                  >
                    <option value="">Selecione (opcional)</option>
                    {AGENTES.map((a) => (
                      <option key={a.key} value={a.key}>
                        {a.nome}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <div className="text-xs font-semibold mb-1" style={{ color: muted }}>
                  Checklist
                </div>
                <TarefaChecklist
                  items={form.checklist}
                  isLight={isLight}
                  onChange={(checklist) => setForm((f) => ({ ...f, checklist }))}
                />
                {form.tipo_tarefa === 'peticao' && form.cliente_id && form.tipo_peticao && (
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

              {officeId && (
                <div
                  className="rounded-xl p-3 space-y-3"
                  style={{
                    background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.03)',
                    border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)',
                  }}
                >
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.ocultar_criador}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, ocultar_criador: e.target.checked }))
                      }
                      className="mt-0.5"
                    />
                    <span>
                      <span className="text-sm font-semibold" style={{ color: text }}>
                        Ocultar quem criou esta tarefa
                      </span>
                      <span className="block text-[11px]" style={{ color: muted }}>
                        Outros veem “Atribuída anonimamente”
                      </span>
                    </span>
                  </label>
                  <div>
                    <label className="block text-xs font-semibold mb-1" style={{ color: muted }}>
                      Quem pode ver a tarefa
                    </label>
                    <select
                      value={form.visibilidade}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          visibilidade: e.target.value as 'equipe' | 'responsavel',
                        }))
                      }
                      className="w-full text-sm rounded-xl px-3 py-2"
                      style={fieldStyle}
                    >
                      <option value="equipe">Toda a equipe</option>
                      <option value="responsavel">Só o responsável</option>
                    </select>
                  </div>
                </div>
              )}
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

      {detalhe && (
        <TarefaDetalhePanel
          tarefa={detalhe}
          isLight={isLight}
          userId={userId}
          officeId={officeId}
          podeAtribuir={podeAtribuir}
          isDono={isDono}
          membros={membros}
          clientes={clientes}
          agentes={AGENTES}
          officeQuery={officeQuery}
          onClose={() => setDetalhe(null)}
          onUpdate={atualizar}
          onDelete={excluir}
          onOpenProfile={openMemberProfile}
        />
      )}
    </div>
  )
}
