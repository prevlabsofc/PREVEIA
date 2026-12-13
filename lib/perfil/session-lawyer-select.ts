/**
 * Colunas explícitas do perfil de sessão (advogado logado).
 * Sem `select('*')`. Só colunas reais de produção (docs/schema + colunas-lawyers).
 * Campos pendentes de migration (tutorial_passo, atuo_sem_sociedade, etc.)
 * ficam de fora do SELECT — o Tour/Cadastro usam soft-fail / localStorage.
 */

export const SESSION_LAWYER_SELECT = [
  'id',
  'email',
  'name',
  'cpf',
  'oab_number',
  'oab_uf',
  'phone',
  'whatsapp',
  'cidade',
  'estado',
  'cep',
  'endereco',
  'logo_url',
  'signature_url',
  'selfie_url',
  'banner_url',
  'plan',
  'role',
  'papel_plataforma',
  'status',
  'office_id',
  'office_role',
  'office_name',
  'trial_expires_at',
  'docs_trial_used',
  'docs_limit',
  'docs_used_total',
  'onboarding_done',
  'is_super_admin',
  'tutorial_concluido',
  // tutorial_chat_concluido: query separada (fetch-tutorial-chat) — soft-fail
  'endereco_mesmo_escritorio',
  'cor_peticao',
  'modulos_ativos',
  'created_at',
].join(', ')

export const SESSION_LAWYER_STALE_MS = 5 * 60 * 1000

/** Subconjunto tipado usado no provider de sessão. */
export type SessionLawyer = {
  id: string
  email: string | null
  name: string | null
  cpf?: string | null
  oab_number?: string | null
  oab_uf?: string | null
  phone?: string | null
  whatsapp?: string | null
  cidade?: string | null
  estado?: string | null
  cep?: string | null
  endereco?: string | null
  logo_url?: string | null
  signature_url?: string | null
  selfie_url?: string | null
  banner_url?: string | null
  plan?: string | null
  role?: string | null
  /** Ex.: admin_conteudo (Fernando) — validação de modelos. */
  papel_plataforma?: string | null
  status?: string | null
  office_id?: string | null
  office_role?: string | null
  office_name?: string | null
  trial_expires_at?: string | null
  docs_trial_used?: number | null
  docs_limit?: number | null
  docs_used_total?: number | null
  onboarding_done?: boolean | null
  is_super_admin?: boolean | null
  tutorial_concluido?: boolean | null
  tutorial_chat_concluido?: boolean | null
  /** Campos locais / pós-migration — não vêm do SELECT canônico. */
  tutorial_passo?: number | null
  tutorial_minis?: unknown
  atuo_sem_sociedade?: boolean | null
  theme_preference?: string | null
  cargo?: string | null
  cor_peticao?: string | null
  modulos_ativos?: unknown
  created_at?: string | null
  endereco_mesmo_escritorio?: boolean | null
  /** Sinal interno OAuth / onboarding. */
  _needs_onboarding_atuacao?: boolean
  [key: string]: unknown
}
