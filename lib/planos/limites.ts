/**
 * Configuração ÚNICA de limites e preços por plano.
 * Fonte da verdade para cotas, /assinatura, checkout e Admin.
 */

import { DESCONTO_ANUAL_PCT } from '@/lib/pagamentos/constantes'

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
  /**
   * Conversas WhatsApp Cloud API por mês (Meta cobra por conversa).
   * 0 = desabilitado no plano. Override por offices.whatsapp_limite_mensal.
   */
  whatsappConversasMes: number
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
    /** Antes: 10 MB — alinhado a 10×20 MB por mensagem no chat. */
    pdfMaxBytes: 20 * MB,
    pdfPorMes: 50,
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
    /** Antes: 10 — comporta várias mensagens com até 10 anexos. */
    anexos: 50,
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
    whatsappConversasMes: 20,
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
    whatsappConversasMes: 50,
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
    whatsappConversasMes: 150,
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
    whatsappConversasMes: 400,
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
    whatsappConversasMes: 2000,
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
  /**
   * Chat Marple IA: 1200 cortava respostas de ~3 parágrafos no meio da frase
   * (stop_reason=max_tokens). 4096 cobre respostas longas sem parecer/análise.
   */
  maxTokensMensagemChat: 4096,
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

export type OrigemPlanoEfetivo =
  | 'super_admin'
  | 'assinatura'
  | 'owner_plan'
  | 'lawyer_plan'
  | 'trial'

export type PlanoEfetivo = {
  planId: PlanoLimiteId
  planRaw: string
  planNome: string
  officeIdRaiz: string | null
  ownerId: string | null
  origem: OrigemPlanoEfetivo
  /** Fim do trial do titular (dono do escritório ou o próprio advogado). */
  trialExpiresAt: string | null
  trialDiasRestantes: number | null
  /** true só quando planId === 'trial' e o prazo já passou. */
  trialExpirado: boolean
  isSuperAdmin: boolean
}

function diasRestantesTrial(iso: string | null): number | null {
  if (!iso) return null
  const ms = new Date(iso).getTime() - Date.now()
  return Math.max(0, Math.ceil(ms / 86400000))
}

function montarPlanoEfetivo(opts: {
  planId: PlanoLimiteId
  planRaw: string
  officeIdRaiz: string | null
  ownerId: string | null
  origem: OrigemPlanoEfetivo
  trialExpiresAt?: string | null
  isSuperAdmin?: boolean
}): PlanoEfetivo {
  const trialExpiresAt =
    opts.planId === 'trial' ? (opts.trialExpiresAt ?? null) : null
  const trialExpirado =
    opts.planId === 'trial' &&
    trialExpiresAt != null &&
    new Date(trialExpiresAt).getTime() <= Date.now()
  return {
    planId: opts.planId,
    planRaw: opts.planRaw,
    planNome: LIMITES_POR_PLANO[opts.planId].nome,
    officeIdRaiz: opts.officeIdRaiz,
    ownerId: opts.ownerId,
    origem: opts.origem,
    trialExpiresAt,
    trialDiasRestantes: diasRestantesTrial(trialExpiresAt),
    trialExpirado,
    isSuperAdmin: Boolean(opts.isSuperAdmin),
  }
}

type AssinaturaRow = {
  plano: string | null
  lawyer_id: string | null
  office_id: string | null
  updated_at: string | null
  status: string | null
  current_period_end: string | null
}

/** Assinatura ativa: status `ativa` e período ainda válido (ou sem data = legado). */
export function assinaturaPeriodoValido(
  row: Pick<AssinaturaRow, 'status' | 'current_period_end'>,
  agora = Date.now(),
): boolean {
  if (String(row.status || '').toLowerCase() !== 'ativa') return false
  if (row.current_period_end == null || String(row.current_period_end).trim() === '') {
    return true
  }
  return new Date(row.current_period_end).getTime() > agora
}

async function buscarAssinaturaAtiva(
  admin: import('@supabase/supabase-js').SupabaseClient,
  opts: { lawyerIds?: string[]; officeIds?: string[] },
): Promise<AssinaturaRow | null> {
  const lawyerIds = (opts.lawyerIds || []).filter(Boolean)
  const officeIds = (opts.officeIds || []).filter(Boolean)
  if (!lawyerIds.length && !officeIds.length) return null

  let q = admin
    .from('assinaturas')
    .select(
      'plano, lawyer_id, office_id, updated_at, status, current_period_end',
    )
    .eq('status', 'ativa')
    .order('updated_at', { ascending: false })
    .limit(10)

  const parts: string[] = []
  for (const id of lawyerIds) parts.push(`lawyer_id.eq.${id}`)
  for (const id of officeIds) parts.push(`office_id.eq.${id}`)
  if (parts.length === 1) {
    const only = parts[0]!
    if (only.startsWith('lawyer_id')) q = q.eq('lawyer_id', lawyerIds[0]!)
    else q = q.eq('office_id', officeIds[0]!)
  } else {
    q = q.or(parts.join(','))
  }

  const { data: subs } = await q
  const agora = Date.now()
  const validas = ((subs || []) as AssinaturaRow[]).filter((s) =>
    assinaturaPeriodoValido(s, agora),
  )
  if (!validas.length) return null

  const preferida =
    validas.find(
      (s) =>
        (s.lawyer_id && lawyerIds.includes(s.lawyer_id)) ||
        (s.office_id && officeIds.includes(s.office_id)),
    ) || validas[0]
  return preferida ?? null
}

function planIdDeAssinatura(raw: string): PlanoLimiteId {
  const known = planoAliasConhecido(raw)
  return known ?? normalizarPlanoDeAssinaturaDesconhecida(raw)
}

/** `lawyers.plan` / texto gravado é teste? (aliases trial/teste). */
export function planGravadoEhTeste(plan: string | null | undefined): boolean {
  if (plan == null || String(plan).trim() === '') return true
  const known = planoAliasConhecido(plan)
  if (known === 'trial') return true
  if (known != null) return false
  const k = String(plan).trim().toLowerCase()
  return k === 'trial' || k === 'teste'
}

/**
 * Resolve `lawyers.plan` quando NÃO é teste.
 * Alias conhecido → id; valor gravado desconhecido → heurística (nunca vira trial).
 */
function planIdDePlanGravadoNaoTeste(
  plan: string,
): { planId: PlanoLimiteId; planRaw: string } | null {
  if (planGravadoEhTeste(plan)) return null
  const known = planoAliasConhecido(plan)
  if (known && known !== 'trial') {
    return { planId: known, planRaw: plan }
  }
  return {
    planId: normalizarPlanoDeAssinaturaDesconhecida(plan),
    planRaw: plan,
  }
}

/**
 * Plano efetivo do ESCRITÓRIO (membros herdam o do dono/matriz).
 *
 * Prioridade:
 * 1. assinatura ativa (escritório ou dono) com período válido
 * 2. lawyers.plan do dono quando NÃO for teste
 * 3. teste (prazo do dono)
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

  const sub = await buscarAssinaturaAtiva(admin, {
    lawyerIds: ownerId ? [ownerId] : [],
    officeIds: officeIdRaiz ? [officeIdRaiz] : [],
  })
  if (sub?.plano) {
    const raw = String(sub.plano)
    const planId = planIdDeAssinatura(raw)
    return montarPlanoEfetivo({
      planId,
      planRaw: raw,
      officeIdRaiz,
      ownerId,
      origem: 'assinatura',
    })
  }

  let ownerPlan: string | null = null
  let ownerTrialExpires: string | null = null
  if (ownerId) {
    const { data: owner } = await admin
      .from('lawyers')
      .select('plan, trial_expires_at')
      .eq('id', ownerId)
      .maybeSingle()
    ownerPlan = owner?.plan != null ? String(owner.plan) : null
    ownerTrialExpires = owner?.trial_expires_at ?? null
  }

  if (ownerPlan) {
    const resolved = planIdDePlanGravadoNaoTeste(ownerPlan)
    if (resolved) {
      return montarPlanoEfetivo({
        planId: resolved.planId,
        planRaw: resolved.planRaw,
        officeIdRaiz,
        ownerId,
        origem: 'owner_plan',
      })
    }
  }

  return montarPlanoEfetivo({
    planId: 'trial',
    planRaw: 'trial',
    officeIdRaiz,
    ownerId,
    origem: 'trial',
    trialExpiresAt: ownerTrialExpires,
  })
}

export type ResolverPlanoUsuarioOpts = {
  userId: string
  officeId?: string | null
  /** Se já conhecido, evita query extra. */
  isSuperAdmin?: boolean
  plan?: string | null
  trialExpiresAt?: string | null
  adminClient?: import('@supabase/supabase-js').SupabaseClient
}

/**
 * Regra ÚNICA de plano efetivo para front e servidor.
 *
 * Prioridade:
 * 1. lawyers.is_super_admin → acesso total (Enterprise), sem trial
 * 2. assinatura ativa (escritório/dono ou do próprio advogado)
 * 3. lawyers.plan gravado quando NÃO for teste
 * 4. teste (dentro do prazo ou bloqueado se vencido)
 *
 * Membro de escritório herda o plano do escritório (dono/matriz).
 */
export async function obterPlanoEfetivoDoUsuario(
  opts: ResolverPlanoUsuarioOpts,
): Promise<PlanoEfetivo> {
  const admin =
    opts.adminClient ??
    (await import('@/lib/supabase/admin')).getAdminClient()

  let isSuperAdmin = opts.isSuperAdmin
  let planSelf = opts.plan
  let trialSelf = opts.trialExpiresAt
  let officeId = opts.officeId ?? null

  if (
    isSuperAdmin === undefined ||
    planSelf === undefined ||
    trialSelf === undefined ||
    officeId == null
  ) {
    const { data: me } = await admin
      .from('lawyers')
      .select('plan, trial_expires_at, is_super_admin, office_id')
      .eq('id', opts.userId)
      .maybeSingle()
    if (isSuperAdmin === undefined) {
      isSuperAdmin = Boolean(me?.is_super_admin)
    }
    if (planSelf === undefined) {
      planSelf = me?.plan != null ? String(me.plan) : null
    }
    if (trialSelf === undefined) {
      trialSelf = me?.trial_expires_at ?? null
    }
    if (officeId == null && me?.office_id) {
      officeId = me.office_id as string
    }
  }

  if (isSuperAdmin) {
    return montarPlanoEfetivo({
      planId: 'enterprise',
      planRaw: 'enterprise',
      officeIdRaiz: officeId,
      ownerId: opts.userId,
      origem: 'super_admin',
      isSuperAdmin: true,
    })
  }

  if (officeId) {
    const efetivo = await obterPlanoEfetivo(officeId, admin)
    // Escritório já tem assinatura ou plan pago do dono → herda.
    if (efetivo.origem === 'assinatura' || efetivo.origem === 'owner_plan') {
      return { ...efetivo, isSuperAdmin: false }
    }
    // Escritório em teste: assinatura pessoal do advogado ainda prevalece (prio 2).
    const subSelf = await buscarAssinaturaAtiva(admin, {
      lawyerIds: [opts.userId],
    })
    if (subSelf?.plano) {
      const raw = String(subSelf.plano)
      return montarPlanoEfetivo({
        planId: planIdDeAssinatura(raw),
        planRaw: raw,
        officeIdRaiz: efetivo.officeIdRaiz,
        ownerId: opts.userId,
        origem: 'assinatura',
      })
    }
    return { ...efetivo, isSuperAdmin: false }
  }

  const sub = await buscarAssinaturaAtiva(admin, {
    lawyerIds: [opts.userId],
  })
  if (sub?.plano) {
    const raw = String(sub.plano)
    return montarPlanoEfetivo({
      planId: planIdDeAssinatura(raw),
      planRaw: raw,
      officeIdRaiz: null,
      ownerId: opts.userId,
      origem: 'assinatura',
    })
  }

  if (planSelf) {
    const resolved = planIdDePlanGravadoNaoTeste(String(planSelf))
    if (resolved) {
      return montarPlanoEfetivo({
        planId: resolved.planId,
        planRaw: resolved.planRaw,
        officeIdRaiz: null,
        ownerId: opts.userId,
        origem: 'lawyer_plan',
      })
    }
  }

  return montarPlanoEfetivo({
    planId: 'trial',
    planRaw: 'trial',
    officeIdRaiz: null,
    ownerId: opts.userId,
    origem: 'trial',
    trialExpiresAt: trialSelf ?? null,
  })
}

/**
 * Front e servidor: bloqueio «Teste encerrado» só com plano efetivo = trial vencido.
 * Nunca use `lawyers.trial_expires_at` isolado sem passar por `obterPlanoEfetivoDoUsuario`.
 */
export function ehAcessoBloqueadoPorTrial(
  input: {
    planId?: string | null
    plan?: string | null
    trialExpirado?: boolean | null
  },
): boolean {
  if (!input.trialExpirado) return false
  const raw = input.planId ?? input.plan
  if (raw == null || String(raw).trim() === '') return true
  return planGravadoEhTeste(String(raw))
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
 * Preço anual (base / Pix) = mensal × 12 × (1 − DESCONTO_ANUAL_PCT/100).
 * Com DESCONTO_ANUAL_PCT = 0 → 12× o mensal (sem inventar desconto).
 * Cálculo canônico no servidor via precoDoCiclo / APIs de checkout.
 */
export function precoAnualDoPlano(plan: string | null | undefined): number {
  const mensal = precoMensalDoPlano(plan)
  const pct = Number(DESCONTO_ANUAL_PCT) || 0
  const fator = Math.max(0, 1 - pct / 100)
  return Math.round(mensal * 12 * fator * 100) / 100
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

