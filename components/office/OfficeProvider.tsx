'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createClientComponentClient } from '@/lib/supabase/client'
import { waitForBrowserAuth } from '@/lib/auth/browser-auth'
import type { Office, OfficeMemberRole } from '@/lib/escritorio'
import { isGestaoRole, legacyToOfficeRole } from '@/lib/escritorio'
import {
  ALL_OFFICES_ID,
  OFFICE_STORAGE_KEY,
  isAllOfficesSelection,
  officeIdsForFilter,
  type AccessibleOffice,
} from '@/lib/office-scope'
import {
  carregarMembrosEscritorio,
  invalidateEquipeCache,
  type MembroEquipe,
} from '@/lib/equipe'
import { useLawyerProfileOptional } from '@/components/providers/ProfileProvider'
import { OFFICES_SELECT_SAFE } from '@/lib/offices-select'
import { OFFICE_UPDATED_EVENT } from '@/lib/perfil/profile-events'

const MEMBERS_STALE_MS = 5 * 60 * 1000
const OFFICES_STALE_MS = 5 * 60 * 1000
const MAX_FETCH_ATTEMPTS = 2

function devCount(table: string) {
  if (process.env.NODE_ENV === 'development') {
    // eslint-disable-next-line no-console
    console.count(`[office] ${table}`)
  }
}

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastErr: unknown
  for (let attempt = 0; attempt <= MAX_FETCH_ATTEMPTS; attempt++) {
    try {
      return await fn()
    } catch (err) {
      lastErr = err
      if (attempt >= MAX_FETCH_ATTEMPTS) break
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt))
    }
  }
  throw lastErr
}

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
  /** Membros do escopo atual (cache 5 min) — use isto em vez de query própria */
  members: MembroEquipe[]
  membersLoading: boolean
  /** Membros (lawyer ids) do escopo atual — para queries legadas por lawyer_id */
  memberIdsOfScope: string[]
  loadMemberIdsOfScope: () => Promise<string[]>
  /** Revalida membros após aceitar convite / editar equipe / trocar escritório */
  refreshMembers: () => Promise<void>
  /** Erro após esgotar retries (não fica em loop) */
  error: string | null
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

/** API canônica F0: { office, members, role, loading, refresh } */
export function useOffice() {
  const ctx = useOfficeScope()
  return {
    office: ctx.currentOffice,
    members: ctx.members,
    role: ctx.currentOffice?.role ?? null,
    loading: ctx.loading || ctx.membersLoading,
    refresh: ctx.refreshOffices,
    error: ctx.error,
    /** extras úteis */
    accessible: ctx.accessible,
    selectedOfficeId: ctx.selectedOfficeId,
    setSelectedOfficeId: ctx.setSelectedOfficeId,
    memberIdsOfScope: ctx.memberIdsOfScope,
  }
}

export function OfficeProvider({ children }: { children: ReactNode }) {
  const supabase = createClientComponentClient()
  const profile = useLawyerProfileOptional()
  const profileRef = useRef(profile)
  profileRef.current = profile

  const [loading, setLoading] = useState(true)
  const [accessible, setAccessible] = useState<AccessibleOffice[]>([])
  const [selectedOfficeId, setSelectedOfficeIdState] = useState<string | null>(null)
  const [memberIdsOfScope, setMemberIdsOfScope] = useState<string[]>([])
  const [members, setMembers] = useState<MembroEquipe[]>([])
  const [membersLoading, setMembersLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const membersFetchedAt = useRef(0)
  const membersScopeKey = useRef('')
  const membersInflight = useRef<Promise<string[]> | null>(null)
  const officesFetchedAt = useRef(0)
  const officesUserId = useRef<string | null>(null)
  const officesInflight = useRef<Promise<void> | null>(null)
  const accessibleRef = useRef(accessible)
  const selectedRef = useRef(selectedOfficeId)
  const memberIdsRef = useRef(memberIdsOfScope)
  accessibleRef.current = accessible
  selectedRef.current = selectedOfficeId
  memberIdsRef.current = memberIdsOfScope

  const refreshOfficesOnly = useCallback(
    async (force = false) => {
      const { user } = await waitForBrowserAuth()
      if (!user) {
        setAccessible([])
        setLoading(false)
        setError(null)
        officesFetchedAt.current = 0
        officesUserId.current = null
        return
      }

      const now = Date.now()
      if (
        !force &&
        officesUserId.current === user.id &&
        officesFetchedAt.current > 0 &&
        now - officesFetchedAt.current < OFFICES_STALE_MS &&
        accessibleRef.current.length > 0
      ) {
        setLoading(false)
        return
      }

      if (officesInflight.current) {
        await officesInflight.current
        if (
          !force &&
          officesUserId.current === user.id &&
          officesFetchedAt.current > 0
        ) {
          return
        }
      }

      const run = (async () => {
        try {
          await withRetry(async () => {
            const { data: memberships, error: memErr } = await supabase
              .from('office_members')
              .select('office_id, role')
              .eq('lawyer_id', user.id)
            devCount('office_members')
            if (memErr) throw new Error(memErr.message)

            const memList = memberships || []
            const directIds = memList.map((m) => m.office_id as string)

            const matrizIds = memList
              .filter((m) => isGestaoRole(m.role as string))
              .map((m) => m.office_id as string)

            let childOffices: Office[] = []
            if (matrizIds.length > 0) {
              const { data: children, error: childErr } = await supabase
                .from('offices')
                .select(OFFICES_SELECT_SAFE)
                .in('parent_office_id', matrizIds)
              devCount('offices')
              if (childErr) {
                console.warn('[office-scope] filiais:', childErr.message)
              }
              childOffices = (((children as unknown) as Office[]) || []).filter(
                (c) => c.is_active !== false,
              )
            }

            const allIds = Array.from(
              new Set([...directIds, ...childOffices.map((c) => c.id)]),
            )
            if (allIds.length === 0) {
              setAccessible([])
              setLoading(false)
              setError(null)
              officesUserId.current = user.id
              officesFetchedAt.current = Date.now()
              return
            }

            const { data: offices, error: offErr } = await supabase
              .from('offices')
              .select(OFFICES_SELECT_SAFE)
              .in('id', allIds)
            devCount('offices')
            if (offErr) throw new Error(offErr.message)

            const byId = new Map(
              (((offices as unknown) as Office[]) || []).map((o) => [o.id, o]),
            )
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
              const podeTodos = list.length >= 1 || list.some((o) => o.is_matriz_gestor)
              if (!podeTodos) next = list[0]?.id || null
            } else if (!next || !list.some((o) => o.id === next)) {
              next = list.find((o) => o.id)?.id || null
              // Preferência do perfil em cache — sem SELECT lawyers.
              const profileOfficeId = profileRef.current?.lawyer?.office_id || null
              if (profileOfficeId && list.some((o) => o.id === profileOfficeId)) {
                next = profileOfficeId
              }
            }
            setSelectedOfficeIdState(next)

            if (next && !isAllOfficesSelection(next) && list.some((o) => o.id === next)) {
              const atual = profileRef.current?.lawyer?.office_id || null
              const atualOk = atual && list.some((o) => o.id === atual)
              if (!atualOk) {
                const office = list.find((o) => o.id === next)
                const patch: { office_id: string; office_name?: string } = { office_id: next }
                if (office?.nome) patch.office_name = office.nome
                const { error: updErr } = await supabase
                  .from('lawyers')
                  .update(patch)
                  .eq('id', user.id)
                if (updErr) {
                  console.warn('[office-scope] auto office_id:', updErr.message)
                } else {
                  // Patch local — não refreshLawyer (quebra cascata).
                  profileRef.current?.patchLawyer(patch)
                }
              }
            }

            officesUserId.current = user.id
            officesFetchedAt.current = Date.now()
            setError(null)
            setLoading(false)
          })
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Falha ao carregar escritórios'
          console.warn('[office-scope]', msg)
          setError(msg)
          setLoading(false)
        }
      })()

      officesInflight.current = run
      try {
        await run
      } finally {
        officesInflight.current = null
      }
    },
    [supabase],
  )

  const loadMembersInternal = useCallback(
    async (force: boolean): Promise<string[]> => {
      const { user } = await waitForBrowserAuth()
      if (!user) {
        setMembers([])
        setMemberIdsOfScope([])
        return []
      }

      const ids = officeIdsForFilter(selectedRef.current, accessibleRef.current)
      const scopeKey = `${user.id}:${ids.slice().sort().join(',')}`
      const now = Date.now()
      if (
        !force &&
        membersScopeKey.current === scopeKey &&
        membersFetchedAt.current > 0 &&
        now - membersFetchedAt.current < MEMBERS_STALE_MS
      ) {
        return memberIdsRef.current.length ? memberIdsRef.current : [user.id]
      }

      if (membersInflight.current) {
        const pending = await membersInflight.current
        if (
          !force &&
          membersScopeKey.current === scopeKey &&
          membersFetchedAt.current > 0
        ) {
          return pending
        }
      }

      const run = (async (): Promise<string[]> => {
        setMembersLoading(true)
        try {
          if (ids.length === 0) {
            const solo = [user.id]
            setMemberIdsOfScope(solo)
            setMembers([])
            membersScopeKey.current = scopeKey
            membersFetchedAt.current = Date.now()
            return solo
          }

          const list = await carregarMembrosEscritorio(supabase, user.id, ids)
          devCount('office_members')
          const arr = list.map((m) => m.id)
          if (arr.length === 0) arr.push(user.id)
          setMembers(list)
          setMemberIdsOfScope(arr)
          membersScopeKey.current = scopeKey
          membersFetchedAt.current = Date.now()
          return arr
        } finally {
          setMembersLoading(false)
        }
      })()

      membersInflight.current = run
      try {
        return await run
      } finally {
        membersInflight.current = null
      }
    },
    [supabase],
  )

  const refreshOffices = useCallback(async () => {
    invalidateEquipeCache()
    membersFetchedAt.current = 0
    officesFetchedAt.current = 0
    await refreshOfficesOnly(true)
    await loadMembersInternal(true)
  }, [refreshOfficesOnly, loadMembersInternal])

  useEffect(() => {
    void refreshOfficesOnly(false)
  }, [refreshOfficesOnly])

  useEffect(() => {
    function onOfficeUpdated() {
      void refreshOffices()
    }
    window.addEventListener(OFFICE_UPDATED_EVENT, onOfficeUpdated)
    // Compat com evento legado da sidebar
    window.addEventListener('marple:escritorio-refresh', onOfficeUpdated)
    return () => {
      window.removeEventListener(OFFICE_UPDATED_EVENT, onOfficeUpdated)
      window.removeEventListener('marple:escritorio-refresh', onOfficeUpdated)
    }
  }, [refreshOffices])

  const setSelectedOfficeId = useCallback(
    (id: string) => {
      setSelectedOfficeIdState(id)
      try {
        localStorage.setItem(OFFICE_STORAGE_KEY, id)
      } catch {
        /* ignore */
      }

      membersFetchedAt.current = 0
      invalidateEquipeCache()

      if (isAllOfficesSelection(id)) return
      void (async () => {
        const { user } = await waitForBrowserAuth()
        if (!user) return
        const office = accessibleRef.current.find((o) => o.id === id)
        const patch: { office_id: string; office_name?: string } = { office_id: id }
        if (office?.nome) patch.office_name = office.nome
        const { error: updErr } = await supabase.from('lawyers').update(patch).eq('id', user.id)
        if (updErr) {
          console.warn('[office-scope] update lawyers.office_id:', updErr.message)
        } else {
          profileRef.current?.patchLawyer(patch)
        }
        // Revalida membros do novo escopo (sem refetch de offices completo).
        membersFetchedAt.current = 0
        await loadMembersInternal(true)
      })()
    },
    [supabase, loadMembersInternal],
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

  const loadMemberIdsOfScope = useCallback(
    () => loadMembersInternal(false),
    [loadMembersInternal],
  )

  const refreshMembers = useCallback(async () => {
    invalidateEquipeCache()
    membersFetchedAt.current = 0
    await loadMembersInternal(true)
  }, [loadMembersInternal])

  // officeIdsKey estável — evita re-fetch quando accessible recria array com mesmos ids
  const officeIdsKey = officeIds.join(',')
  useEffect(() => {
    if (loading) return
    void loadMembersInternal(false)
  }, [loading, selectedOfficeId, officeIdsKey, loadMembersInternal])

  const value = useMemo<OfficeContextValue>(
    () => ({
      loading,
      accessible,
      selectedOfficeId,
      currentOffice,
      isAllMode,
      isMatrizGestor,
      officeIds,
      setSelectedOfficeId,
      refreshOffices,
      members,
      membersLoading,
      memberIdsOfScope,
      loadMemberIdsOfScope,
      refreshMembers,
      error,
    }),
    [
      loading,
      accessible,
      selectedOfficeId,
      currentOffice,
      isAllMode,
      isMatrizGestor,
      officeIds,
      setSelectedOfficeId,
      refreshOffices,
      members,
      membersLoading,
      memberIdsOfScope,
      loadMemberIdsOfScope,
      refreshMembers,
      error,
    ],
  )

  return <OfficeContext.Provider value={value}>{children}</OfficeContext.Provider>
}
