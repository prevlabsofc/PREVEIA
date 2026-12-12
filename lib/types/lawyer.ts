import { docsLimitDoPlano, normalizarPlano } from "@/lib/planos/limites";

export type LawyerPlan =
  | "trial"
  | "starter"
  | "plus"
  | "premium"
  | "enterprise";

export type LawyerStatus = "active" | "suspended" | "canceled";

export type LawyerRole = "lawyer" | "super_admin";

export type Lawyer = {
  id: string;
  email: string;
  name: string | null;
  cpf: string | null;
  whatsapp: string | null;
  phone: string | null;
  oab_number: string | null;
  oab_uf: string | null;
  /**
   * Legado: TRFs de atuação (coluna mantida no banco; não é mais pedida no cadastro).
   * Competência na petição vem do endereço do cliente.
   */
  trfs_atuacao?: string[] | null;
  /** Legado opcional — não é mais pedido no cadastro. */
  trf_padrao?: string | null;
  /** Legado opcional — não é mais pedido no cadastro. */
  vara_padrao?: string | null;
  selfie_url: string | null;
  endereco_mesmo_escritorio: boolean | null;
  /** Marple: dispensa nome do escritório na petição/completude. */
  atuo_sem_sociedade?: boolean | null;
  endereco_cep: string | null;
  endereco_logradouro: string | null;
  endereco_numero: string | null;
  endereco_complemento: string | null;
  endereco_bairro: string | null;
  endereco_cidade: string | null;
  endereco_uf: string | null;
  office_id: string | null;
  office_role: string | null;
  role: LawyerRole | null;
  plan: LawyerPlan | string | null;
  status: LawyerStatus | string | null;
  onboarding_done: boolean | null;
  tutorial_concluido: boolean | null;
  tutorial_chat_concluido?: boolean | null;
  tutorial_passo?: number | null;
  tutorial_minis?: Record<string, boolean> | null;
  trial_start: string | null;
  trial_expires_at: string | null;
  docs_trial_used: number | null;
  /** Alias de compatibilidade → coluna real `docs_used_total`. */
  docs_used: number | null;
  docs_used_total?: number | null;
  [key: string]: unknown;
};

/**
 * Fallback legado (client-side). Preferir `/api/consumo` → `obterResumoCota`.
 * Usa limite canônico do plano (não o campo docs_limit desatualizado).
 */
export function getDocsUsage(lawyer: Lawyer): { used: number; limit: number } {
  const plan = normalizarPlano(lawyer.plan);
  const limit = docsLimitDoPlano(plan);
  // Preferir docs do mês (docs_used_total / alias docs_used) quando existir.
  const used =
    plan === "trial"
      ? lawyer.docs_trial_used ?? 0
      : lawyer.docs_used_total ?? lawyer.docs_used ?? lawyer.docs_trial_used ?? 0;
  return { used, limit };
}

export function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  const diff = new Date(iso).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (24 * 60 * 60 * 1000)));
}

export function userInitials(name: string | null, email: string): string {
  if (name && name.trim().length > 0) {
    const parts = name.trim().split(/\s+/);
    const first = parts[0]?.[0] ?? "";
    const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
    return (first + last).toUpperCase();
  }
  return (email[0] ?? "?").toUpperCase();
}
