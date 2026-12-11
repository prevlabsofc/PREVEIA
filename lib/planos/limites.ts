/**
 * Configuração ÚNICA de limites e preços por plano.
 * Fonte da verdade para cotas, /assinatura, checkout e Admin.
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
   * Autônomo/Trial = 1 (sem equipe). Pequeno = 3. Médio/Enterprise = ilimitado.
   */
  maxUsuariosAtivos: number | null
  /** Preço mensal em R$ (0 = gratuito / trial). */
  precoMensalBrl: number
  /** Importação em massa de clientes. */
  importacaoMassa: boolean
  /** Suporte prioritário. */
  suportePrioritario: boolean
  /** Suporte dedicado (Enterprise). */
  suporteDedicado: boolean
  /** Onboarding assistido (Enterprise). */
  onboardingAssistido: boolean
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
    maxUsuariosAtivos: 1,
    precoMensalBrl: 0,
    importacaoMassa: false,
    suportePrioritario: false,
    suporteDedicado: false,
    onboardingAssistido: false,
  },
  starter: {
    nome: 'Autônomo',
    peticoes: 30,
    mensagens: 500,
    anexos: 100,
    anexoMaxBytes: 20 * MB,
    contratosIa: 20,
    peticoesLifeTime: false,
    trialDias: null,
    escopoCota: 'user',
    maxUsuariosAtivos: 1,
    precoMensalBrl: 97,
    importacaoMassa: false,
    suportePrioritario: false,
    suporteDedicado: false,
    onboardingAssistido: false,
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
    precoMensalBrl: 210,
    importacaoMassa: false,
    suportePrioritario: false,
    suporteDedicado: false,
    onboardingAssistido: false,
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
    precoMensalBrl: 379,
    importacaoMassa: true,
    suportePrioritario: true,
    suporteDedicado: false,
    onboardingAssistido: false,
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
    precoMensalBrl: 997,
    importacaoMassa: true,
    suportePrioritario: true,
    suporteDedicado: true,
    onboardingAssistido: true,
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

/** Planos comerciais pagos (ordem de exibição). */
export const PLANOS_COMERCIAIS: PlanoLimiteId[] = [
  'starter',
  'plus',
  'premium',
  'enterprise',
]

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

/**
 * Pacotes avulsos legados (compat).
 * Preferir lib/planos/pacotes.ts para novos fluxos / preços completos.
 */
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
    precoBrl: 55,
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
  /** @deprecated use maxMensagensPorHoraTrial — mantido por compat. */
  maxMensagensPorHora: 30,
  /** Plano Teste (trial): mensagens IA Geral por hora. */
  maxMensagensPorHoraTrial: 30,
  /** Planos pagos (exceto Enterprise): mensagens IA Geral por hora. */
  maxMensagensPorHoraPago: 120,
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

/** Preço mensal (R$). */
export function precoMensalDoPlano(plan: string | null | undefined): number {
  return limitesDoPlano(plan).precoMensalBrl
}

/**
 * Preço anual = mensal × 10 (2 meses grátis).
 */
export function precoAnualDoPlano(plan: string | null | undefined): number {
  return precoMensalDoPlano(plan) * 10
}

export type CicloCobranca = 'mensal' | 'anual'

export function precoDoCiclo(
  plan: string | null | undefined,
  ciclo: CicloCobranca,
): number {
  return ciclo === 'anual' ? precoAnualDoPlano(plan) : precoMensalDoPlano(plan)
}

/** Benefícios listados no card de /assinatura (só o que o plano tem). */
export function beneficiosComerciaisDoPlano(planId: PlanoLimiteId): string[] {
  const L = LIMITES_POR_PLANO[planId]
  const fmt = (n: number) => n.toLocaleString('pt-BR')
  const itens: string[] = []

  if (planId === 'enterprise') {
    itens.push('Tudo do Médio')
    itens.push(`${fmt(L.peticoes)} petições por mês`)
    itens.push(`${fmt(L.mensagens)} mensagens`)
    itens.push(`${fmt(L.anexos)} anexos por mês`)
    itens.push(`${fmt(L.contratosIa)} contratos por mês`)
    itens.push('Equipe ilimitada (cota compartilhada pelo escritório)')
    itens.push('Importação em massa')
    itens.push('Suporte dedicado')
    itens.push('Onboarding assistido')
    itens.push('Cotas ampliadas e configuráveis')
    return itens
  }

  itens.push(`${fmt(L.peticoes)} petições por mês`)
  itens.push(`${fmt(L.mensagens)} mensagens`)
  itens.push(`${fmt(L.anexos)} anexos por mês`)
  itens.push(`${fmt(L.contratosIa)} contratos por mês`)
  itens.push('Petições previdenciárias prontas para revisar')

  if (planId === 'starter') {
    itens.push('1 usuário')
    itens.push('Export PDF')
  } else if (planId === 'plus') {
    itens.push('Equipe: até 3 usuários')
    itens.push('Export PDF + DOCX')
    itens.push('IA Consultora')
  } else if (planId === 'premium') {
    itens.push('Equipe ilimitada (cota compartilhada pelo escritório)')
    itens.push('Importação em massa')
    itens.push('Suporte prioritário')
  }

  return itens
}

/**
 * Limite de mensagens IA / hora.
 * `null` = sem limite (Enterprise ou super admin).
 */
export function maxMensagensPorHoraDoPlano(
  plan: string | null | undefined,
  opts?: { isSuperAdmin?: boolean },
): number | null {
  if (opts?.isSuperAdmin) return null
  const id = normalizarPlano(plan)
  if (id === 'enterprise') return null
  if (id === 'trial') return LIMITES_CHAMADA.maxMensagensPorHoraTrial
  return LIMITES_CHAMADA.maxMensagensPorHoraPago
}

/** Próximo horário (UTC Date) em que o bucket horário libera. */
export function liberaEmDoBucketHora(bucketUtc: string, agora = new Date()): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})$/.exec(String(bucketUtc || '').trim())
  if (!m) {
    const d = new Date(agora)
    d.setUTCMinutes(0, 0, 0)
    d.setUTCHours(d.getUTCHours() + 1)
    return d
  }
  return new Date(
    Date.UTC(
      Number(m[1]),
      Number(m[2]) - 1,
      Number(m[3]),
      Number(m[4]) + 1,
      0,
      0,
      0,
    ),
  )
}

/** HH:MM no fuso de Brasília. */
export function formatHoraLiberacaoBr(d: Date): string {
  return d.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'America/Sao_Paulo',
  })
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

