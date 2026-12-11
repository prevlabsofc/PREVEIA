'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { createBrowserClient } from '@supabase/ssr'
import type { Office, OfficeMemberRole } from '@/lib/escritorio'
import { isGestaoRole, legacyToOfficeRole } from '@/lib/escritorio'
import {
  ALL_OFFICES_ID,
  OFFICE_STORAGE_KEY,
  isAllOfficesSelection,
  officeIdsForFilter,
  type AccessibleOffice,
} from '@/lib/office-scope'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type OfficeContextValue = {
  loading: boolean
  accessible: AccessibleOffice[]
  selectedOfficeId: string | null
  /** null quando modo "Todos" */
  currentOffice: AccessibleOffice | null
  isAllMode: boolean
  /** dono/gestor de ao menos uma matriz */
  isMatrizGestor: boolean
  officeIds: string[]
  setSelectedOfficeId: (id: string) => void
  refreshOffices: () => Promise<void>
  /** Membros (lawyer ids) do escopo atual — para queries legadas por lawyer_id */
  memberIdsOfScope: string[]
  loadMemberIdsOfScope: () => Promise<string[]>
}

const OfficeContext = createContext<OfficeContextValue | null>(null)

export function useOfficeScope(): OfficeContextValue {
  const ctx = useContext(OfficeContext)
  if (!ctx) {
    throw new Error('useOfficeScope deve ser usado dentro de OfficeProvider')
  }
  return ctx
}

/** Hook seguro quando o provider pode não estar montado (páginas fora do dashboard). */
export function useOfficeScopeOptional(): OfficeContextValue | null {
  return useContext(OfficeContext)
}

export function OfficeProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [accessible, setAccessible] = useState<AccessibleOffice[]>([])
  const [selectedOfficeId, setSelectedOfficeIdState] = useState<string | null>(null)
  const [memberIdsOfScope, setMemberIdsOfScope] = useState<string[]>([])

  const refreshOffices = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      setAccessible([])
      setLoading(false)
      return
    }

    const { data: memberships } = await supabase
      .from('office_members')
      .select('office_id, role')
      .eq('lawyer_id', user.id)

    const memList = memberships || []
    const directIds = memList.map((m) => m.office_id as string)

    // Filiais sob matrizes onde sou dono/gestor
    const matrizIds = memList
      .filter((m) => isGestaoRole(m.role as string))
      .map((m) => m.office_id as string)

    let childOffices: Office[] = []
    if (matrizIds.length > 0) {
      const { data: children, error: childErr } = await supabase
        .from('offices')
        .select('*')
        .in('parent_office_id', matrizIds)
      if (childErr) {
        console.warn('[office-scope] filiais:', childErr.message)
      }
      childOffices = ((children as Office[]) || []).filter((c) => c.is_active !== false)
    }

    const allIds = Array.from(
      new Set([...directIds, ...childOffices.map((c) => c.id)]),
    )
    if (allIds.length === 0) {
      setAccessible([])
      setLoading(false)
      return
    }

    const { data: offices } = await supabase.from('offices').select('*').in('id', allIds)
    const byId = new Map(((offices as Office[]) || []).map((o) => [o.id, o]))
    const roleByOffice = new Map(
      memList.map((m) => [m.office_id as string, legacyToOfficeRole(m.role as string)]),
    )

    const list: AccessibleOffice[] = []
    for (const id of allIds) {
      const o = byId.get(id)
      if (!o) continue
      if (o.is_active === false && !roleByOffice.has(id)) continue
      const role = roleByOffice.get(id) || ('advogado' as OfficeMemberRole)
      const isMatriz = !o.parent_office_id
      list.push({
        ...o,
        role,
        is_matriz: isMatriz,
        is_matriz_gestor: isMatriz && isGestaoRole(role),
      })
    }

    // Filiais acessíveis só via hierarquia: role efetivo = visão matriz
    for (const child of childOffices) {
      if (list.some((x) => x.id === child.id)) continue
      if (child.is_active === false) continue
      list.push({
        ...child,
        role: 'advogado',
        is_matriz: false,
        is_matriz_gestor: false,
      })
    }

    list.sort((a, b) => {
      if (a.is_matriz !== b.is_matriz) return a.is_matriz ? -1 : 1
      return (a.nome || '').localeCompare(b.nome || '', 'pt-BR')
    })

    setAccessible(list)

    const saved =
      typeof window !== 'undefined' ? localStorage.getItem(OFFICE_STORAGE_KEY) : null
    let next = saved
    if (next === ALL_OFFICES_ID) {
      // Qualquer usuário com acesso a ≥1 escritório (ou CEO matriz) pode usar "Todos"
      const podeTodos = list.length >= 1 || list.some((o) => o.is_matriz_gestor)
      if (!podeTodos) next = list[0]?.id || null
    } else if (!next || !list.some((o) => o.id === next)) {
      next = list.find((o) => o.id)?.id || null
      // Preferência: office do perfil
      const { data: me } = await supabase
        .from('lawyers')
        .select('office_id')
        .eq('id', user.id)
        .maybeSingle()
      if (me?.office_id && list.some((o) => o.id === me.office_id)) {
        next = me.office_id
      }
    }
    setSelectedOfficeIdState(next)

    // Sync silencioso: se há membership e lawyers.office_id está vazio/inválido,
    // grava o primeiro escritório ativo sem mostrar UI.
    if (next && !isAllOfficesSelection(next) && list.some((o) => o.id === next)) {
      void (async () => {
        const { data: me } = await supabase
          .from('lawyers')
          .select('office_id')
          .eq('id', user.id)
          .maybeSingle()
        const atual = (me?.office_id as string | null) || null
        const atualOk = atual && list.some((o) => o.id === atual)
        if (!atualOk) {
          const office = list.find((o) => o.id === next)
          const patch: { office_id: string; office_name?: string } = { office_id: next }
          if (office?.nome) patch.office_name = office.nome
          const { error } = await supabase.from('lawyers').update(patch).eq('id', user.id)
          if (error) {
            console.warn('[office-scope] auto office_id:', error.message)
          }
        }
      })()
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    void refreshOffices()
  }, [refreshOffices])

  const setSelectedOfficeId = useCallback(
    (id: string) => {
      setSelectedOfficeIdState(id)
      try {
        localStorage.setItem(OFFICE_STORAGE_KEY, id)
      } catch {
        /* ignore */
      }

      // Persiste escritório ativo no perfil (lawyers.office_id) e recarrega dados
      // via officeIds nos consumidores. Modo "Todos" não altera lawyers.office_id.
      if (isAllOfficesSelection(id)) return
      void (async () => {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (!user) return
        const office = accessible.find((o) => o.id === id)
        const patch: { office_id: string; office_name?: string } = { office_id: id }
        if (office?.nome) patch.office_name = office.nome
        const { error } = await supabase.from('lawyers').update(patch).eq('id', user.id)
        if (error) {
          console.warn('[office-scope] update lawyers.office_id:', error.message)
        }
      })()
    },
    [accessible],
  )

  const isMatrizGestor = useMemo(
    () => accessible.some((o) => o.is_matriz_gestor),
    [accessible],
  )

  const isAllMode = isAllOfficesSelection(selectedOfficeId)
  const currentOffice = useMemo(() => {
    if (!selectedOfficeId || isAllMode) return null
    return accessible.find((o) => o.id === selectedOfficeId) || null
  }, [accessible, selectedOfficeId, isAllMode])

  const officeIds = useMemo(
    () => officeIdsForFilter(selectedOfficeId, accessible),
    [selectedOfficeId, accessible],
  )

  const loadMemberIdsOfScope = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return []

    const ids = officeIdsForFilter(selectedOfficeId, accessible)
    if (ids.length === 0) return [user.id]

    const { data: members } = await supabase
      .from('office_members')
      .select('lawyer_id')
      .in('office_id', ids)

    const set = new Set((members || []).map((m) => m.lawyer_id as string))
    // Fallback legado: lawyers.office_id
    const { data: lawyers } = await supabase
      .from('lawyers')
      .select('id')
      .in('office_id', ids)
    for (const l of lawyers || []) set.add(l.id as string)

    if (set.size === 0) set.add(user.id)
    const arr = Array.from(set)
    setMemberIdsOfScope(arr)
    return arr
  }, [accessible, selectedOfficeId])

  useEffect(() => {
    if (loading) return
    void loadMemberIdsOfScope()
  }, [loading, loadMemberIdsOfScope, selectedOfficeId])

  const value: OfficeContextValue = {
    loading,
    accessible,
    selectedOfficeId,
    currentOffice,
    isAllMode,
    isMatrizGestor,
    officeIds,
    setSelectedOfficeId,
    refreshOffices,
    memberIdsOfScope,
    loadMemberIdsOfScope,
  }

  return <OfficeContext.Provider value={value}>{children}</OfficeContext.Provider>
}
