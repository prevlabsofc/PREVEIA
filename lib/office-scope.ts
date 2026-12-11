/**
 * Escopo de escritório atual (matriz / filial / visão consolidada).
 */

import type { Office, OfficeMemberRole } from '@/lib/escritorio'

export const OFFICE_STORAGE_KEY = 'marple_current_office_id'
export const ALL_OFFICES_ID = '__all__'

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

/** Páginas que mostram visão consolidada "Todos os escritórios" para dono da matriz. */
export function pageSupportsAllOffices(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return (
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/controladoria') ||
    pathname.startsWith('/prazos') ||
    pathname.startsWith('/equipe')
  )
}

export function rotuloOfficeRole(role: OfficeMemberRole): string {
  if (role === 'dono') return 'Dono'
  if (role === 'gestor') return 'Gestor'
  return 'Advogado'
}
