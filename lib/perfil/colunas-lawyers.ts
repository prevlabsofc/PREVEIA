/**
 * Colunas REAIS de `public.lawyers` em produção.
 * Qualquer select/insert/update deve usar somente estas (ou subset).
 * Colunas novas exigem migration + `_COPIAR_NO_SUPABASE_*` antes do código depender delas.
 */
export const LAWYERS_COLUNAS_REAIS = [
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
  'honorarios_pct',
  'trf_padrao',
  'vara_padrao',
  'role',
  'papel_plataforma',
  'plan',
  'trial_start',
  'trial_expires_at',
  'docs_trial_used',
  'docs_limit',
  'docs_used_total',
  'onboarding_done',
  'status',
  'last_seen',
  'created_at',
  'updated_at',
  'office_id',
  'office_role',
  'office_name',
  'specialty',
  'fee_percent',
  'stripe_customer_id',
  'stripe_subscription_id',
  'last_login',
  'docs_count',
  'cor_peticao',
  'city',
  'banner_url',
  'modulos_ativos',
  'dias_sem_contato_alerta',
  'is_super_admin',
  'endereco_citacao_inss',
  'tutorial_concluido',
  'tutorial_chat_concluido',
  'selfie_url',
  'endereco_mesmo_escritorio',
  // Tarefa D — após aplicar 20270108_D_sobre_escritorio
  'sobre_slogan',
  'sobre_texto',
  'sobre_areas',
  'sobre_exibir',
] as const

export type LawyerColunaReal = (typeof LAWYERS_COLUNAS_REAIS)[number]

const SET = new Set<string>(LAWYERS_COLUNAS_REAIS)

/** Remove chaves que não existem em produção (evita Postgres 42703). */
export function filtrarPatchLawyers(
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(patch)) {
    if (SET.has(k)) out[k] = v
  }
  return out
}

/**
 * Colunas usadas no código mas AUSENTES na lista real até migration aplicada.
 * Não selecionar/atualizar sem soft-fail.
 */
export const LAWYERS_COLUNAS_PENDENTES_MIGRATION = [
  'estilo_peticao',
  'theme_preference',
  'tutorial_passo',
  'tutorial_minis',
  'ia_aprender',
  'ia_compartilhar_memoria_escritorio',
  'atuo_sem_sociedade',
  'endereco_cep',
  'endereco_logradouro',
  'endereco_numero',
  'endereco_complemento',
  'endereco_bairro',
  'endereco_cidade',
  'endereco_uf',
] as const
