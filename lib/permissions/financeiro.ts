import { can, type CanContext } from './can'

/**
 * Financeiro do escritório: dono/CEO ou quem tem `access_financeiro`.
 */
export type LawyerAuthzFinanceiro = {
  role?: string | null
  office_role?: string | null
  canContext?: CanContext
}

export function podeAcessarFinanceiro(
  lawyer: LawyerAuthzFinanceiro | null | undefined
): boolean {
  if (!lawyer) return false
  if (lawyer.role === 'super_admin') return true
  if (can(lawyer.canContext, 'access_financeiro')) return true
  // Fallback legado: dono do escritório antes do cargo carregar
  if (lawyer.office_role === 'owner' || lawyer.office_role === 'dono') return true
  return false
}
