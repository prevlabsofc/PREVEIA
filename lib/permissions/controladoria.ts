import { isCargo, type Cargo } from "./cargos";
import { can, type CanContext } from "./can";

/**
 * Controladoria: visão gerencial do funil — sócio, admin de plataforma,
 * dono do escritório ou quem tem a permissão `access_controladoria`.
 */
export type LawyerAuthzControladoria = {
  cargo?: string | null;
  role?: string | null;
  office_role?: string | null;
  /** Contexto de permissões de `office_roles` (opcional). */
  canContext?: CanContext;
};

export function podeAcessarControladoria(
  lawyer: LawyerAuthzControladoria | null | undefined
): boolean {
  if (!lawyer) return false;
  if (lawyer.role === "super_admin") return true;
  if (can(lawyer.canContext, "access_controladoria")) return true;
  if (isCargo(lawyer.cargo) && (lawyer.cargo as Cargo) === "socio") return true;
  if (!lawyer.cargo && lawyer.office_role === "owner") return true;
  return false;
}
