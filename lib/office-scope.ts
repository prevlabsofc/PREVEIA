/**
 * Escopo de escritório atual (matriz / filial / visão consolidada).
 */

import type { Office, OfficeMemberRole } from '@/lib/escritorio'

export const OFFICE_STORAGE_KEY = 'marple_current_office_id'
export const ALL_OFFICES_ID = '__all__'

/** Escopo de listagens (Clientes / Documentos / Tarefas). */
export const LIST_SCOPE_STORAGE_KEY = 'marple_list_scope'
export type ListScopeMode = 'current' | 'all'

export const PERSONAL_OFFICE_ID = '__personal__'
export const PERSONAL_OFFICE_LABEL = 'Pessoal'

export type OfficeScopeMode = 'single' | 'all'

export type AccessibleOffice = Office & {
  role: OfficeMemberRole
  is_matriz: boolean
  /** true se o usuário é dono/gestor desta matriz */
  is_matriz_gestor: boolean
}

export function isAllOfficesSelection(id: string | null | undefined): boolean {
  return id === ALL_OFFICES_ID
}

export function officeIdsForFilter(
  selectedId: string | null,
  accessible: AccessibleOffice[],
): string[] {
  if (!selectedId || isAllOfficesSelection(selectedId)) {
    return accessible.map((o) => o.id)
  }
  return [selectedId]
}

/** Páginas com visão consolidada "Todos" (topo + listagens). */
export function pageSupportsAllOffices(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return (
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/controladoria') ||
    pathname.startsWith('/prazos') ||
    pathname.startsWith('/equipe') ||
    pathname.startsWith('/clientes') ||
    pathname.startsWith('/documentos') ||
    pathname.startsWith('/tarefas')
  )
}

export function readListScope(): ListScopeMode {
  if (typeof window === 'undefined') return 'current'
  try {
    const v = localStorage.getItem(LIST_SCOPE_STORAGE_KEY)
    return v === 'all' ? 'all' : 'current'
  } catch {
    return 'current'
  }
}

export function writeListScope(mode: ListScopeMode): void {
  try {
    localStorage.setItem(LIST_SCOPE_STORAGE_KEY, mode)
  } catch {
    /* ignore */
  }
}

/**
 * IDs efetivos para filtrar listagens conforme escopo de página + seletor do topo.
 * Em "all": todos os acessíveis; em "current": o office do topo (ou todos se topo já for Todos).
 */
export function listScopeOfficeIds(
  listScope: ListScopeMode,
  selectedOfficeId: string | null,
  accessible: AccessibleOffice[],
): { officeIds: string[]; includePersonal: boolean; isAllMode: boolean } {
  if (listScope === 'all' || isAllOfficesSelection(selectedOfficeId)) {
    return {
      officeIds: accessible.map((o) => o.id),
      includePersonal: true,
      isAllMode: true,
    }
  }
  if (selectedOfficeId) {
    return { officeIds: [selectedOfficeId], includePersonal: false, isAllMode: false }
  }
  return {
    officeIds: accessible.map((o) => o.id),
    includePersonal: true,
    isAllMode: accessible.length === 0,
  }
}

export function rotuloEscritorio(
  officeId: string | null | undefined,
  accessible: AccessibleOffice[],
): string {
  if (!officeId) return PERSONAL_OFFICE_LABEL
  return accessible.find((o) => o.id === officeId)?.nome || 'Escritório'
}

export function rotuloOfficeRole(role: OfficeMemberRole): string {
  if (role === 'dono') return 'Dono'
  if (role === 'gestor') return 'Gestor'
  return 'Advogado'
}
