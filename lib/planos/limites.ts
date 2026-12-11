/**
 * Configuração ÚNICA de limites por plano.
 * Fonte da verdade para cotas de produto (petições, mensagens, anexos, contratos IA).
 */

export type PlanoLimiteId =
  | 'trial'
  | 'starter'
  | 'plus'
  | 'premium'
  | 'enterprise'

/** Quem consome a cota mensal: usuário individual ou escritório (assinatura). */
export type EscopoCota = 'office' | 'user'

export type LimitesPlano = {
  /** Petições. No trial é total (não mensal); nos pagos é por mês. */
  peticoes: number
  /** Mensagens IA Geral (e ajustes de trecho) por mês. */
  mensagens: number
  /** Análises de anexo por mês. */
  anexos: number
  /** Tamanho máximo de anexo em bytes. */
  anexoMaxBytes: number
  /** Contratos/procurações personalizados COM IA por mês. */
  contratosIa: number
  /** Trial: petições são lifetime; true = contagem total. */
  peticoesLifeTime: boolean
  /** Dias de trial (só trial). */
  trialDias: number | null
  /** Nome comercial. */
  nome: string
  /**
   * Escopo da cota mensal.
   * - `office`: todos os membros (e sub-escritórios da mesma assinatura) compartilham.
   * - `user`: cota individual por advogado.
   */
  escopoCota: EscopoCota
  /**
   * Máximo de usuários ativos no escritório (null = sem teto neste plano).
   * Ex.: Pequeno = 3; ao convidar o 4º, sugerir upgrade para o Médio.
   */
  maxUsuariosAtivos: number | null
}

const MB = 1024 * 1024

/** Limites canônicos por plano. */
export const LIMITES_POR_PLANO: Record<PlanoLimiteId, LimitesPlano> = {
  trial: {
    nome: 'Teste',
    peticoes: 5,
    mensagens: 50,
    anexos: 10,
    anexoMaxBytes: 10 * MB,
    contratosIa: 3,
    peticoesLifeTime: true,
    trialDias: 7,
    escopoCota: 'user',
    maxUsuariosAtivos: null,
  },
  starter: {
    nome: 'Autônomo',
    peticoes: 30,
    mensagens: 300,
    anexos: 100,
    anexoMaxBytes: 20 * MB,
    contratosIa: 20,
    peticoesLifeTime: false,
    trialDias: null,
    escopoCota: 'user',
    maxUsuariosAtivos: null,
  },
  plus: {
    nome: 'Pequeno',
    peticoes: 80,
    mensagens: 800,
    anexos: 300,
    anexoMaxBytes: 20 * MB,
    contratosIa: 60,
    peticoesLifeTime: false,
    trialDias: null,
    escopoCota: 'user',
    maxUsuariosAtivos: 3,
  },
  premium: {
    nome: 'Médio',
    peticoes: 200,
    mensagens: 2000,
    anexos: 800,
    anexoMaxBytes: 20 * MB,
    contratosIa: 150,
    peticoesLifeTime: false,
    trialDias: null,
    escopoCota: 'office',
    maxUsuariosAtivos: null,
  },
  enterprise: {
    nome: 'Enterprise',
    peticoes: 2000,
    mensagens: 20000,
    anexos: 5000,
    anexoMaxBytes: 20 * MB,
    contratosIa: 1000,
    peticoesLifeTime: false,
    trialDias: null,
    escopoCota: 'office',
    maxUsuariosAtivos: null,
  },
}

/** Alias comerciais → id interno. */
export const PLANO_ALIAS: Record<string, PlanoLimiteId> = {
  trial: 'trial',
  teste: 'trial',
  starter: 'starter',
  autonomo: 'starter',
  'autônomo': 'starter',
  plus: 'plus',
  pequeno: 'plus',
  premium: 'premium',
  medio: 'premium',
  'médio': 'premium',
  enterprise: 'enterprise',
}

export type TipoCota = 'peticao' | 'mensagem' | 'anexo' | 'contrato_ia'

export const TIPO_COTA_COLUNA: Record<
  TipoCota,
  'peticoes' | 'mensagens' | 'anexos' | 'contratos_ia'
> = {
  peticao: 'peticoes',
  mensagem: 'mensagens',
  anexo: 'anexos',
  contrato_ia: 'contratos_ia',
}

export const TIPO_COTA_LABEL: Record<TipoCota, string> = {
  peticao: 'Petições',
  mensagem: 'Mensagens',
  anexo: 'Anexos',
  contrato_ia: 'Contratos/procurações com IA',
}

/** Pacotes avulsos (planos pagos). */
export const PACOTES_AVULSOS = {
  mensagens_500: {
    id: 'mensagens_500' as const,
    tipo: 'mensagem' as TipoCota,
    quantidade: 500,
    precoBrl: 29,
    label: '+500 mensagens',
  },
  peticoes_20: {
    id: 'peticoes_20' as const,
    tipo: 'peticao' as TipoCota,
    quantidade: 20,
    precoBrl: 39,
    label: '+20 petições',
  },
}

export type PacoteAvulsoId = keyof typeof PACOTES_AVULSOS

/** Limites anti-abuso por chamada. */
export const LIMITES_CHAMADA = {
  maxTokensPeticao: 8000,
  maxTokensTrecho: 1500,
  maxTokensMensagemChat: 1200,
  maxTokensAnalise: 6000,
  maxTokensContratoIa: 8000,
  maxPaginasPdf: 100,
  maxAnexosPorMensagem: 10,
  maxMensagensPorHora: 30,
  /** Anexo: teto absoluto (planos pagos); trial usa LIMITES_POR_PLANO.trial.anexoMaxBytes. */
  anexoMaxBytesPago: 20 * MB,
}

export function normalizarPlano(
  plan: string | null | undefined,
): PlanoLimiteId {
  const key = String(plan || 'trial')
    .trim()
    .toLowerCase()
  return PLANO_ALIAS[key] ?? 'trial'
}

export function limitesDoPlano(
  plan: string | null | undefined,
): LimitesPlano {
  return LIMITES_POR_PLANO[normalizarPlano(plan)]
}

/** docs_limit legado alinhado à config única. */
export function docsLimitDoPlano(plan: string | null | undefined): number {
  return limitesDoPlano(plan).peticoes
}

export function periodoAtualYm(d = new Date()): string {
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

/** Bucket horário UTC para rate limit (YYYY-MM-DDTHH). */
export function horaAtualUtcBucket(d = new Date()): string {
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  const h = String(d.getUTCHours()).padStart(2, '0')
  return `${y}-${m}-${day}T${h}`
}
