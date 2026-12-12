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
  /** Tamanho máximo de anexo em bytes (teto geral; preferir pdfMaxBytes / imagemMaxBytes). */
  anexoMaxBytes: number
  /** Contratos/procurações personalizados COM IA por mês. */
  contratosIa: number
  /**
   * Espaço total de arquivos (PDF, imagens, docs gerados).
   * Contagem contínua (não zera no mês). null = sem teto.
   */
  espacoBytes: number
  /**
   * Itens na memória da IA. null = alto (sem teto prático na UI).
   * Ajustável: só trocar o número abaixo.
   */
  memoriaItens: number | null
  /** Tamanho máximo por arquivo PDF. */
  pdfMaxBytes: number
  /** Quantidade de PDFs enviados por mês. null = sem teto. */
  pdfPorMes: number | null
  /** Tamanho máximo por imagem. */
  imagemMaxBytes: number
  /** Quantidade de imagens enviadas por mês. null = sem teto. */
  imagemPorMes: number | null
  /**
   * Páginas processadas em leitura/OCR por mês.
   * null = sem teto. Fonte fácil de ajustar.
   */
  paginasLeituraPorMes: number | null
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
const GB = 1024 * MB

/**
 * Limites de armazenamento / anexos por tipo — valores canônicos (F1-03).
 * Ajuste só aqui; a UI e as APIs leem via limitesDoPlano().
 */
export const LIMITES_ARMAZENAMENTO_REF = {
  trial: {
    espacoBytes: 512 * MB,
    memoriaItens: 30,
    pdfMaxBytes: 10 * MB,
    pdfPorMes: 10,
    imagemMaxBytes: 5 * MB,
    imagemPorMes: 20,
    paginasLeituraPorMes: 100,
  },
  starter: {
    espacoBytes: 2 * GB,
    memoriaItens: 100,
    pdfMaxBytes: 20 * MB,
    pdfPorMes: 50,
    imagemMaxBytes: 8 * MB,
    imagemPorMes: 100,
    paginasLeituraPorMes: 500,
  },
  plus: {
    espacoBytes: 10 * GB,
    memoriaItens: 300,
    pdfMaxBytes: 25 * MB,
    pdfPorMes: 150,
    imagemMaxBytes: 10 * MB,
    imagemPorMes: 300,
    paginasLeituraPorMes: 2_000,
  },
  premium: {
    espacoBytes: 30 * GB,
    memoriaItens: 1_000,
    pdfMaxBytes: 30 * MB,
    pdfPorMes: 400,
    imagemMaxBytes: 12 * MB,
    imagemPorMes: 800,
    paginasLeituraPorMes: 8_000,
  },
  enterprise: {
    espacoBytes: 100 * GB,
    memoriaItens: null as number | null,
    pdfMaxBytes: 50 * MB,
    pdfPorMes: null as number | null,
    imagemMaxBytes: 15 * MB,
    imagemPorMes: null as number | null,
    paginasLeituraPorMes: null as number | null,
  },
} as const

/** Limites canônicos por plano. */
export const LIMITES_POR_PLANO: Record<PlanoLimiteId, LimitesPlano> = {
  trial: {
    nome: 'Teste',
    peticoes: 5,
    mensagens: 50,
    anexos: 10,
    anexoMaxBytes: LIMITES_ARMAZENAMENTO_REF.trial.pdfMaxBytes,
    ...LIMITES_ARMAZENAMENTO_REF.trial,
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
    anexoMaxBytes: LIMITES_ARMAZENAMENTO_REF.starter.pdfMaxBytes,
    ...LIMITES_ARMAZENAMENTO_REF.starter,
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
    anexoMaxBytes: LIMITES_ARMAZENAMENTO_REF.plus.pdfMaxBytes,
    ...LIMITES_ARMAZENAMENTO_REF.plus,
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
    anexoMaxBytes: LIMITES_ARMAZENAMENTO_REF.premium.pdfMaxBytes,
    ...LIMITES_ARMAZENAMENTO_REF.premium,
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
    anexoMaxBytes: LIMITES_ARMAZENAMENTO_REF.enterprise.pdfMaxBytes,
    ...LIMITES_ARMAZENAMENTO_REF.enterprise,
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

/** Alias comerciais → id interno (chaves sempre em minúsculas). */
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
  'plano enterprise': 'enterprise',
  plano_enterprise: 'enterprise',
  planoenterprise: 'enterprise',
}

/** Resolve alias conhecido sem fallback silencioso. */
export function planoAliasConhecido(
  plan: string | null | undefined,
): PlanoLimiteId | null {
  if (plan == null || String(plan).trim() === '') return null
  const key = String(plan).trim().toLowerCase()
  if ((LIMITES_POR_PLANO as Record<string, LimitesPlano>)[key]) {
    return key as PlanoLimiteId
  }
  return PLANO_ALIAS[key] ?? null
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

/**
 * Normaliza id de plano. Valor desconhecido NÃO vira Autônomo em silêncio:
 * loga `plano desconhecido` e usa `fallback` (padrão: Teste).
 * Preferir `obterPlanoEfetivo` para o plano do escritório.
 */
export function normalizarPlano(
  plan: string | null | undefined,
  opts?: { fallback?: PlanoLimiteId; silencioso?: boolean },
): PlanoLimiteId {
  const fallback = opts?.fallback ?? 'trial'
  if (plan == null || String(plan).trim() === '') return fallback
  const known = planoAliasConhecido(plan)
  if (known) return known
  if (!opts?.silencioso) {
    console.error('plano desconhecido', plan)
  }
  return fallback
}

export function limitesDoPlano(
  plan: string | null | undefined,
): LimitesPlano {
  return LIMITES_POR_PLANO[normalizarPlano(plan)]
}

export type OrigemPlanoEfetivo = 'assinatura' | 'owner_plan' | 'trial'

export type PlanoEfetivo = {
  planId: PlanoLimiteId
  planRaw: string
  planNome: string
  officeIdRaiz: string
  ownerId: string | null
  origem: OrigemPlanoEfetivo
}

/**
 * Plano efetivo do ESCRITÓRIO (não do usuário logado).
 * Fonte: assinatura ativa do dono → lawyers.plan do dono → Teste.
 * Sub-escritórios herdam o plano do escritório pai (matriz).
 */
export async function obterPlanoEfetivo(
  officeId: string,
  adminClient?: import('@supabase/supabase-js').SupabaseClient,
): Promise<PlanoEfetivo> {
  const admin =
    adminClient ??
    (await import('@/lib/supabase/admin')).getAdminClient()

  let officeIdRaiz = officeId
  const { data: officeRow } = await admin
    .from('offices')
    .select('id, parent_office_id, owner_id')
    .eq('id', officeId)
    .maybeSingle()

  if (officeRow?.parent_office_id) {
    officeIdRaiz = officeRow.parent_office_id as string
  } else if (officeRow?.id) {
    officeIdRaiz = officeRow.id as string
  }

  let ownerId =
    (officeRow?.parent_office_id
      ? null
      : (officeRow?.owner_id as string | null)) || null

  if (officeRow?.parent_office_id || !ownerId) {
    const { data: raiz } = await admin
      .from('offices')
      .select('id, owner_id')
      .eq('id', officeIdRaiz)
      .maybeSingle()
    ownerId = (raiz?.owner_id as string | null) || ownerId
  }

  // 1) Assinatura ativa do escritório / dono
  let planoAssinatura: string | null = null
  if (ownerId || officeIdRaiz) {
    let q = admin
      .from('assinaturas')
      .select('plano, lawyer_id, office_id, updated_at, status')
      .eq('status', 'ativa')
      .order('updated_at', { ascending: false })
      .limit(5)

    if (ownerId && officeIdRaiz) {
      q = q.or(`lawyer_id.eq.${ownerId},office_id.eq.${officeIdRaiz}`)
    } else if (ownerId) {
      q = q.eq('lawyer_id', ownerId)
    } else {
      q = q.eq('office_id', officeIdRaiz)
    }

    const { data: subs } = await q
    const match =
      (subs || []).find(
        (s) =>
          (ownerId && s.lawyer_id === ownerId) ||
          (s.office_id && s.office_id === officeIdRaiz),
      ) || (subs || [])[0]
    if (match?.plano) planoAssinatura = String(match.plano)
  }

  if (planoAssinatura) {
    const known = planoAliasConhecido(planoAssinatura)
    const planId = known ?? normalizarPlanoDeAssinaturaDesconhecida(planoAssinatura)
    return {
      planId,
      planRaw: planoAssinatura,
      planNome: LIMITES_POR_PLANO[planId].nome,
      officeIdRaiz,
      ownerId,
      origem: 'assinatura',
    }
  }

  // 2) Fallback: lawyers.plan do dono
  if (ownerId) {
    const { data: owner } = await admin
      .from('lawyers')
      .select('plan')
      .eq('id', ownerId)
      .maybeSingle()
    if (owner?.plan) {
      const raw = String(owner.plan)
      const known = planoAliasConhecido(raw)
      if (known) {
        return {
          planId: known,
          planRaw: raw,
          planNome: LIMITES_POR_PLANO[known].nome,
          officeIdRaiz,
          ownerId,
          origem: 'owner_plan',
        }
      }
      console.error('plano desconhecido', raw)
      // Sem assinatura ativa e plano do dono desconhecido → Teste
    }
  }

  return {
    planId: 'trial',
    planRaw: 'trial',
    planNome: LIMITES_POR_PLANO.trial.nome,
    officeIdRaiz,
    ownerId,
    origem: 'trial',
  }
}

/**
 * Assinatura ativa com valor não mapeado: nunca vira Autônomo/Teste em silêncio.
 * Heurística + log; prioriza Enterprise se o texto indicar.
 */
function normalizarPlanoDeAssinaturaDesconhecida(raw: string): PlanoLimiteId {
  console.error('plano desconhecido', raw)
  const k = String(raw).trim().toLowerCase()
  if (k.includes('enter')) return 'enterprise'
  if (k.includes('prem') || k.includes('méd') || k.includes('medio')) {
    return 'premium'
  }
  if (k.includes('plus') || k.includes('pequ')) return 'plus'
  if (k.includes('start') || k.includes('auton') || k.includes('autôn')) {
    return 'starter'
  }
  // Assinatura paga ativa sem alias: trata como Enterprise (não bloqueia assentos).
  return 'enterprise'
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

/** Espaço total (bytes) do plano. */
export function espacoBytesDoPlano(plan: string | null | undefined): number {
  return limitesDoPlano(plan).espacoBytes
}

/**
 * Limite de itens da memória da IA.
 * `null` = alto / sem teto prático (Enterprise).
 */
export function memoriaItensDoPlano(
  plan: string | null | undefined,
): number | null {
  return limitesDoPlano(plan).memoriaItens
}

/** Limites de anexo por tipo (PDF / imagem / leitura). */
export function limitesAnexoPorTipo(plan: string | null | undefined): {
  pdfMaxBytes: number
  pdfPorMes: number | null
  imagemMaxBytes: number
  imagemPorMes: number | null
  paginasLeituraPorMes: number | null
  anexoMaxBytes: number
} {
  const L = limitesDoPlano(plan)
  return {
    pdfMaxBytes: L.pdfMaxBytes,
    pdfPorMes: L.pdfPorMes,
    imagemMaxBytes: L.imagemMaxBytes,
    imagemPorMes: L.imagemPorMes,
    paginasLeituraPorMes: L.paginasLeituraPorMes,
    anexoMaxBytes: L.anexoMaxBytes,
  }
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

