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
  CheckSquare,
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
  type LucideIcon,
} from 'lucide-react'
import { PageTitle } from '@/components/ui/PageTitle'
import { GlassCard } from '@/components/GlassCard'
import { MiniTourOnMount } from '@/components/tutorial/MiniTourOnMount'
import { ClienteCombobox } from '@/components/clientes/ClienteCombobox'
import { CadastroIncompletoCard } from '@/components/cadastro/CadastroIncompletoCard'
import { useCadastroIncompleto } from '@/components/cadastro/CadastroIncompletoProvider'
import { TarefaChecklist } from '@/components/tarefas/TarefaChecklist'
import { MembroMultiSelect, type MembroOpt } from '@/components/tarefas/MembroMultiSelect'
import { PersonAvatar } from '@/components/avatar/PersonAvatar'
import { resolverCorCargo } from '@/lib/role-color'
import { urlFotoPerfil } from '@/lib/selfie/upload'
import {
  NovaTarefaModal,
  emptyTarefaForm,
  taskRowToFormState,
  type TarefaFormState,
} from '@/components/tarefas/NovaTarefaModal'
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
  TASK_STATUS,
  TASK_TIPOS,
  TIPO_TAREFA_ROTULO,
  TIPO_TAREFA_VISUAL,
  diasAtePrazo,
  type TaskRow,
  type TaskStatus,
  type TaskTipo,
} from '@/lib/tasks'
import { carregarMembrosEscritorio, officeIdsComFiliais } from '@/lib/equipe'
import { isTaskCategoria } from '@/lib/tarefas/checklists'
import { listarCargosEscritorio, type OfficeRoleRow } from '@/lib/permissions/office-roles'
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
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

type ClienteOpt = { id: string; name: string }
type Visao = 'minhas' | 'equipe'
type Modo = 'lista' | 'quadro'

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
  const cor = membro?.roleCor || '#9CA3AF'
  const label =
    membro?.roleNome ||
    (membro?.cargo ? rotuloCargo(membro.cargo) : null) ||
    'Membro'
  const nomeExibir = comoEu ? 'Eu' : membro?.name || '—'
  const foto = urlFotoPerfil(membro?.selfie_url, membro?.logo_url)
  const inner = (
    <>
      <PersonAvatar
        name={comoEu ? 'Eu' : membro?.name}
        src={foto}
        size={32}
        roleCor={membro?.roleCor}
        roleNome={label}
        isOwner={membro?.isOwner}
        surfaceColor={isLight ? '#FFFFFF' : '#141410'}
      />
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
        return (
          <button
            key={id}
            type="button"
            title={m?.name || ''}
            onClick={(e) => {
              e.stopPropagation()
              onOpen(id)
            }}
            className="cursor-pointer hover:opacity-80 -ml-1 first:ml-0 border-0 bg-transparent p-0"
          >
            <PersonAvatar
              name={m?.name}
              src={urlFotoPerfil(m?.selfie_url, m?.logo_url)}
              size={28}
              roleCor={m?.roleCor}
              roleNome={m?.roleNome}
              isOwner={m?.isOwner}
              surfaceColor={isLight ? '#fff' : '#141410'}
            />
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
  const {
    progresso: progressoCadastro,
    atuarSemEscritorio,
    podeAtuarSemEscritorio,
    refresh: refreshCadastro,
  } = useCadastroIncompleto()
  const { refreshOffices } = useOfficeScope()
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
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [formBaseline, setFormBaseline] = useState('')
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

  const [form, setForm] = useState<TarefaFormState>(() => emptyTarefaForm(null))
  const [salvandoModelo, setSalvandoModelo] = useState(false)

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
      .select('id, office_id, name, selfie_url')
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
    // Responsável / Acompanhar: escritório atual + sub-escritórios
    const memberOfficeIds = await officeIdsComFiliais(supabase, scopeOfficeIds)

    setOfficeId(oid)
    setDicaEscritorio(scopeOfficeIds.length === 0 && accessible.length === 0)

    let membrosUI: MembroOpt[] = []
    if (memberOfficeIds.length > 0) {
      const time = await carregarMembrosEscritorio(supabase, user.id, memberOfficeIds)
      const roles = oid ? await listarCargosEscritorio(supabase, oid) : []
      setCargos(roles)

      membrosUI = time.map((t) => ({
        id: t.id,
        name: t.name,
        roleNome: t.role_nome || null,
        roleCor: resolverCorCargo({
          isOwner: !!t.is_owner,
          roleCor: t.role_cor || null,
        }),
        isOwner: !!t.is_owner,
        selfie_url: t.selfie_url || null,
      }))

      if (!membrosUI.some((m) => m.id === user.id)) {
        membrosUI.unshift({
          id: user.id,
          name: me?.name || 'Eu',
          selfie_url: me?.selfie_url || null,
        })
      }
    } else {
      membrosUI = [
        {
          id: user.id,
          name: me?.name || 'Eu',
          selfie_url: me?.selfie_url || null,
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
        setMeuRoleCor(
          resolverCorCargo({
            isOwner: !!json.permissoes?.isOwner || !!json.permissoes?.isDono,
            roleCor: json.permissoes?.roleCor || null,
          })
        )
        // Atualiza cargo do usuário atual na lista de membros
        setMembros((list) =>
          list.map((m) =>
            m.id === user.id
              ? {
                  ...m,
                  roleNome:
                    json.permissoes?.roleNome ||
                    (json.permissoes?.isOwner || json.permissoes?.isDono
                      ? 'CEO / Dono'
                      : m.roleNome),
                  roleCor: resolverCorCargo({
                    isOwner: !!json.permissoes?.isOwner,
                    roleCor: json.permissoes?.roleCor || m.roleCor,
                  }),
                  isOwner: !!json.permissoes?.isOwner,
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

  const formDirty = useMemo(() => {
    if (!showForm) return false
    return JSON.stringify(form) !== formBaseline
  }, [form, formBaseline, showForm])

  function fecharFormTarefa() {
    setShowForm(false)
    setEditingTaskId(null)
  }

  function abrirNova() {
    setEditingTaskId(null)
    const inicial = emptyTarefaForm(userId)
    setForm(inicial)
    setFormBaseline(JSON.stringify(inicial))
    setShowForm(true)
  }

  async function abrirEdicao(t: TaskRow) {
    let row = t
    try {
      const res = await fetch(`/api/tarefas/${t.id}${officeQuery ? `?${officeQuery}` : ''}`)
      if (res.ok) {
        const j = await res.json()
        if (j.tarefa) row = j.tarefa as TaskRow
      }
    } catch {
      /* mantém dados da lista */
    }
    const inicial = taskRowToFormState(row)
    setEditingTaskId(row.id)
    setForm(inicial)
    setFormBaseline(JSON.stringify(inicial))
    setShowForm(true)
  }

  function payloadDoForm() {
    const categoria = isTaskCategoria(form.categoria) ? form.categoria : null
    return {
      titulo: form.titulo,
      descricao: form.descricao || null,
      categoria,
      beneficio: form.beneficio || null,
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
      // Visível para a equipe — UI de privacidade removida; colunas permanecem no banco.
      ocultar_criador: false,
      visibilidade: 'equipe' as const,
    }
  }

  async function salvarChecklistModelo() {
    if (!officeId || !isTaskCategoria(form.categoria) || !form.beneficio) return
    setSalvandoModelo(true)
    try {
      const res = await fetch('/api/tarefas/checklist-modelo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-office-id': officeId,
        },
        body: JSON.stringify({
          office_id: officeId,
          categoria: form.categoria,
          beneficio: form.beneficio,
          itens: form.checklist,
        }),
      })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        setErro(j.error || 'Não foi possível salvar o checklist do escritório')
      }
    } finally {
      setSalvandoModelo(false)
    }
  }

  async function salvarFormTarefa() {
    if (!form.titulo.trim() || !form.categoria || !form.beneficio) return
    setSalvando(true)
    if (editingTaskId) {
      const ok = await atualizar(editingTaskId, {
        ...payloadDoForm(),
        office_id: officeId,
      })
      setSalvando(false)
      if (!ok) return
      setShowForm(false)
      setEditingTaskId(null)
      return
    }
    const res = await fetch(`/api/tarefas${officeQuery ? `?${officeQuery}` : ''}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(officeId ? { 'x-office-id': officeId } : {}),
      },
      body: JSON.stringify({
        ...payloadDoForm(),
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
    setEditingTaskId(null)
    await carregar()
  }

  async function atualizar(id: string, patch: Record<string, unknown>): Promise<boolean> {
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
      return false
    }
    const j = await res.json()
    if (j.tarefa) {
      setTarefas((list) => list.map((t) => (t.id === j.tarefa.id ? j.tarefa : t)))
      if (detalhe?.id === j.tarefa.id) setDetalhe(j.tarefa)
    }
    return true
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
          <TarefaChecklist
            items={t.checklist}
            isLight={isLight}
            compact
            readOnly
            onChange={() => {}}
          />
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
      <MiniTourOnMount id="tarefas" />
      <FadeUp index={0} className="mb-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-black mb-1">
              <PageTitle icon={CheckSquare} accent="Tarefas" iconSize={28} />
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
          <button
            type="button"
            data-tour="tarefas-nova"
            onClick={abrirNova}
            className="btn-gold flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm"
          >
            <Plus size={16} /> Nova tarefa
          </button>
        </div>
      </FadeUp>

      {dicaEscritorio && progressoCadastro && !progressoCadastro.completo && (
        <div className="mb-6 flex justify-center">
          <CadastroIncompletoCard
            progresso={progressoCadastro}
            nomeArea="Tarefas em equipe"
            isLight={isLight}
            compact
            onAtuarSemEscritorio={
              podeAtuarSemEscritorio
                ? async () => {
                    const ok = await atuarSemEscritorio()
                    if (ok) {
                      await refreshOffices()
                      await refreshCadastro()
                    }
                  }
                : undefined
            }
          />
        </div>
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

      <div data-tour="tarefas-filtros">
      <GlassCard intensity={0.4} style={{ padding: 14, marginBottom: 16 }}>
        <div className="flex items-center gap-2 mb-2">
          <Filter size={14} color="#D4AF37" />
          <span className="text-xs font-bold" style={{ color: text }}>
            Filtros
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          <select
            id="tarefas-filtro-tipo"
            name="filtro_tipo"
            aria-label="Filtrar por tipo"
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
            id="tarefas-filtro-responsavel"
            name="filtro_responsavel"
            aria-label="Filtrar por responsável"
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
              id="tarefas-filtro-cargo"
              name="filtro_cargo"
              aria-label="Filtrar por cargo"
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
          <ClienteCombobox
            id="tarefas-filtro-cliente"
            value={filtroCliente}
            onChange={(id) => setFiltroCliente(id)}
            isLight={isLight}
            allowNone
            noneLabel="Cliente"
            allowCreate={false}
            aria-label="Filtrar por cliente"
            style={{ ...fieldStyle, height: 36, minWidth: 160, fontSize: 12, borderRadius: 8 }}
          />
          <input
            id="tarefas-filtro-prazo"
            name="filtro_prazo_ate"
            type="date"
            value={filtroPrazoAte}
            onChange={(e) => setFiltroPrazoAte(e.target.value)}
            className="text-xs rounded-lg px-2 py-2"
            style={fieldStyle}
            title="Prazo até"
            aria-label="Prazo até"
          />
        </div>
      </GlassCard>
      </div>

      <TabTransition tabKey={`${visao}-${modo}`}>
      {modo === 'quadro' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4" data-tour="tarefas-quadro">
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
        <div
          className="grid gap-3"
          style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))' }}
          data-tour="tarefas-quadro"
        >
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

      <NovaTarefaModal
        open={showForm}
        title={editingTaskId ? 'Editar tarefa' : 'Nova tarefa'}
        isLight={isLight}
        form={form}
        onChange={setForm}
        onClose={fecharFormTarefa}
        onSubmit={() => void salvarFormTarefa()}
        salvando={salvando}
        dirty={formDirty}
        membros={membros}
        clientes={clientes}
        officeId={officeId}
        podeAtribuir={podeAtribuir}
        userId={userId}
        onSalvarChecklistModelo={() => void salvarChecklistModelo()}
        salvandoModelo={salvandoModelo}
      />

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
          officeQuery={officeQuery}
          onClose={() => setDetalhe(null)}
          onUpdate={atualizar}
          onDelete={excluir}
          onOpenProfile={openMemberProfile}
          onEdit={() => void abrirEdicao(detalhe)}
        />
      )}
    </div>
  )
}
