/** Tipos dos lembretes de ativação Marple (Resend + cron diário). */

export const TIPOS_LEMBRETE = [
  'cadastro_incompleto',
  'primeira_peticao',
  'trial_acabando',
  'inativo',
] as const

export type TipoLembrete = (typeof TIPOS_LEMBRETE)[number]

/** Ordem de prioridade no mesmo dia (maior = primeiro). */
export const PRIORIDADE_TIPO: Record<TipoLembrete, number> = {
  cadastro_incompleto: 40,
  primeira_peticao: 30,
  trial_acabando: 20,
  inativo: 10,
}

export type EtapaCadastro = 1 | 3 | 7
export type EtapaPrimeiraPeticao = 2 | 5 | 10
/** 2 = dois dias antes do fim; 0 = no dia do fim. */
export type EtapaTrial = 2 | 0
export type EtapaInativo = 14

export type LembreteCandidato = {
  userId: string
  email: string
  nome: string
  tipo: TipoLembrete
  etapa: number
  /** URL do CTA principal (path absoluto no app ou completo). */
  ctaHref: string
  ctaLabel: string
  subject: string
  /** Linhas curtas do corpo (já escapadas ou plain — template escapa). */
  paragrafos: string[]
  /** Lista opcional (ex.: campos pendentes do cadastro). */
  lista?: string[]
  /** Motivo legível (dry-run / logs). */
  motivo: string
}

export type LawyerLembreteRow = {
  id: string
  email: string | null
  name: string | null
  created_at: string
  plan: string | null
  trial_expires_at: string | null
  receber_lembretes: boolean | null
  role: string | null
  is_super_admin?: boolean | null
  // campos de cadastro
  whatsapp: string | null
  phone: string | null
  cidade: string | null
  estado: string | null
  oab_uf: string | null
  cpf: string | null
  signature_url: string | null
  endereco_mesmo_escritorio: boolean | null
  endereco_cep: string | null
  endereco_logradouro: string | null
  endereco: string | null
  endereco_cidade: string | null
  endereco_uf: string | null
  cep: string | null
}

export const LABELS_TIPO: Record<TipoLembrete, string> = {
  cadastro_incompleto: 'Cadastro incompleto',
  primeira_peticao: 'Primeira petição',
  trial_acabando: 'Trial acabando',
  inativo: 'Inativo',
}
