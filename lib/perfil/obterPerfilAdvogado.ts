/**
 * Fonte única de perfil do advogado logado (servidor).
 * Resolve lawyers por auth.uid() (= lawyers.id), garante registro mínimo
 * e o escritório ativo (preferido / office_id / membership por convite).
 *
 * Select/insert usam SOMENTE colunas confirmadas em produção
 * (docs/schema-producao.md).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { ALL_OFFICES_ID, isAllOfficesSelection } from '@/lib/office-scope'
import { resolverSelfieUrlParaExibicao } from '@/lib/selfie/upload'

/** Colunas reais de `lawyers` usadas neste módulo (lista explícita). */
export const LAWYER_SELECT =
  'id, email, name, plan, status, office_id, office_role, trial_expires_at, docs_trial_used, docs_used_total, docs_limit, is_super_admin, logo_url, selfie_url, oab_number, oab_uf, created_at'

export type LawyerPerfilRow = {
  id: string
  name: string | null
  email: string | null
  plan: string | null
  status: string | null
  office_id: string | null
  office_role: string | null
  trial_expires_at: string | null
  docs_trial_used: number | null
  /** Alias de compatibilidade → `docs_used_total` no banco. */
  docs_used: number | null
  docs_used_total: number | null
  docs_limit: number | null
  is_super_admin?: boolean | null
  logo_url?: string | null
  selfie_url?: string | null
  oab_number?: string | null
  oab_uf?: string | null
  created_at?: string | null
  [key: string]: unknown
}

export type EscritorioPerfil = {
  id: string
  nome: string | null
  parent_office_id?: string | null
}

export type PerfilAdvogado = {
  lawyer: LawyerPerfilRow
  officeId: string | null
  office: EscritorioPerfil | null
  /** true se a linha em lawyers foi criada nesta chamada */
  created: boolean
}

export type ObterPerfilAdvogadoOpts = {
  /** Escritório do seletor (header). Ignorado se "Todos". */
  officeIdPreferido?: string | null
  email?: string | null
  name?: string | null
  /** Default: admin (service role). */
  supabase?: SupabaseClient
  /** Se false, não cria linha ausente (só busca). Default true. */
  criarSeAusente?: boolean
}

function adminOuFornecido(
  supabase?: SupabaseClient,
): SupabaseClient | null {
  if (supabase) return supabase
  return tryCreateAdminClient()
}

function nomeFallback(email?: string | null, name?: string | null): string {
  const n = String(name || '').trim()
  if (n) return n
  const e = String(email || '').trim()
  if (e.includes('@')) return e.split('@')[0] || 'Advogado'
  return 'Advogado'
}

function normalizarLawyerRow(raw: Record<string, unknown> | null): LawyerPerfilRow | null {
  if (!raw?.id) return null
  const total =
    typeof raw.docs_used_total === 'number'
      ? raw.docs_used_total
      : raw.docs_used_total != null
        ? Number(raw.docs_used_total) || null
        : null
  return {
    ...(raw as LawyerPerfilRow),
    id: String(raw.id),
    name: (raw.name as string) ?? null,
    email: (raw.email as string) ?? null,
    plan: (raw.plan as string) ?? null,
    status: (raw.status as string) ?? null,
    office_id: (raw.office_id as string) ?? null,
    office_role: (raw.office_role as string) ?? null,
    trial_expires_at: (raw.trial_expires_at as string) ?? null,
    docs_trial_used:
      raw.docs_trial_used != null ? Number(raw.docs_trial_used) || 0 : null,
    docs_used_total: total,
    docs_used: total,
    docs_limit: raw.docs_limit != null ? Number(raw.docs_limit) || null : null,
    is_super_admin: Boolean(raw.is_super_admin),
  }
}

async function buscarPorId(
  db: SupabaseClient,
  userId: string,
): Promise<{ data: LawyerPerfilRow | null; error: { message: string; code?: string } | null }> {
  const { data, error } = await db
    .from('lawyers')
    .select(LAWYER_SELECT)
    .eq('id', userId)
    .maybeSingle()
  if (error) {
    return { data: null, error: { message: error.message, code: error.code } }
  }
  return { data: normalizarLawyerRow(data as Record<string, unknown> | null), error: null }
}

async function buscarPorEmail(
  db: SupabaseClient,
  email: string,
): Promise<LawyerPerfilRow | null> {
  const { data, error } = await db
    .from('lawyers')
    .select(LAWYER_SELECT)
    .ilike('email', email.trim())
    .maybeSingle()
  if (error) {
    console.error('[obterPerfilAdvogado] busca por email falhou:', error.code || error.message)
    return null
  }
  return normalizarLawyerRow(data as Record<string, unknown> | null)
}

/**
 * Insert mínimo: só id, email, name, created_at — via client admin.
 */
async function criarLawyerMinimo(
  userId: string,
  email?: string | null,
  name?: string | null,
): Promise<LawyerPerfilRow | null> {
  const admin = tryCreateAdminClient()
  if (!admin) {
    console.error('[obterPerfilAdvogado] insert: cliente admin indisponível')
    return null
  }

  const row = {
    id: userId,
    email: String(email || '').trim(),
    name: nomeFallback(email, name),
    created_at: new Date().toISOString(),
  }

  const first = await admin
    .from('lawyers')
    .insert(row)
    .select(LAWYER_SELECT)
    .single()

  if (first.data) {
    return normalizarLawyerRow(first.data as Record<string, unknown>)
  }

  // Corrida: outro request criou
  if (first.error) {
    const again = await buscarPorId(admin, userId)
    if (again.data) return again.data
    console.error(
      '[obterPerfilAdvogado] insert falhou:',
      first.error.code || first.error.message,
    )
  }
  return null
}

async function primeiroOfficeDoMembro(
  db: SupabaseClient,
  lawyerId: string,
): Promise<string | null> {
  const { data, error } = await db
    .from('office_members')
    .select('office_id')
    .eq('lawyer_id', lawyerId)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (error) {
    // created_at pode não existir — tenta sem order
    const fallback = await db
      .from('office_members')
      .select('office_id')
      .eq('lawyer_id', lawyerId)
      .limit(1)
      .maybeSingle()
    return (fallback.data?.office_id as string) || null
  }
  return (data?.office_id as string) || null
}

async function usuarioTemAcessoAoOffice(
  db: SupabaseClient,
  lawyerId: string,
  officeId: string,
): Promise<boolean> {
  const { data: mem } = await db
    .from('office_members')
    .select('office_id')
    .eq('lawyer_id', lawyerId)
    .eq('office_id', officeId)
    .maybeSingle()
  if (mem?.office_id) return true

  const { data: law } = await db
    .from('lawyers')
    .select('office_id')
    .eq('id', lawyerId)
    .eq('office_id', officeId)
    .maybeSingle()
  return Boolean(law?.office_id)
}

async function carregarOffice(
  db: SupabaseClient,
  officeId: string,
): Promise<EscritorioPerfil | null> {
  const { data, error } = await db
    .from('offices')
    .select('id, nome, parent_office_id')
    .eq('id', officeId)
    .maybeSingle()
  if (error || !data) return null
  return {
    id: data.id as string,
    nome: (data.nome as string) || null,
    parent_office_id: (data.parent_office_id as string) || null,
  }
}

/**
 * Retorna advogado + escritório ativo. Cria registro mínimo em lawyers se
 * a conta existir no Auth mas ainda não tiver linha (ex.: só entrou por convite).
 */
export async function obterPerfilAdvogado(
  userId: string,
  opts: ObterPerfilAdvogadoOpts = {},
): Promise<PerfilAdvogado> {
  if (!userId) {
    console.error('[obterPerfilAdvogado] userId ausente')
    throw Object.assign(new Error('Usuário não autenticado.'), {
      codigo: 'perfil_indisponivel',
      code: 'perfil_indisponivel',
    })
  }

  const db = adminOuFornecido(opts.supabase)
  if (!db) {
    console.error('[obterPerfilAdvogado] cliente admin indisponível')
    throw Object.assign(new Error('Configuração do servidor incompleta.'), {
      codigo: 'config_ausente',
      code: 'config_ausente',
    })
  }

  let created = false
  let lawyer: LawyerPerfilRow | null = null

  const byId = await buscarPorId(db, userId)
  if (byId.error) {
    console.error(
      '[obterPerfilAdvogado] select por id:',
      byId.error.code || byId.error.message,
    )
  }
  lawyer = byId.data

  if (!lawyer && opts.email?.trim()) {
    lawyer = await buscarPorEmail(db, opts.email)
    if (lawyer && lawyer.id !== userId) {
      console.warn('[obterPerfilAdvogado] perfil encontrado por email com id distinto do auth', {
        authPresent: true,
        idsDiferentes: true,
      })
    }
  }

  if (!lawyer && opts.criarSeAusente !== false) {
    lawyer = await criarLawyerMinimo(userId, opts.email, opts.name)
    created = Boolean(lawyer)
    if (created) {
      console.info('[obterPerfilAdvogado] registro mínimo criado para usuário sem lawyers')
    }
  }

  if (!lawyer) {
    console.error('[obterPerfilAdvogado] perfil ausente após busca/criação', {
      temEmail: Boolean(opts.email?.trim()),
      criarSeAusente: opts.criarSeAusente !== false,
    })
    throw Object.assign(
      new Error('Não foi possível carregar seu perfil. Tente novamente.'),
      { codigo: 'perfil_indisponivel', code: 'perfil_indisponivel' },
    )
  }

  // Resolve escritório ativo
  let officeId: string | null = null
  const preferido = opts.officeIdPreferido?.trim() || null
  if (preferido && !isAllOfficesSelection(preferido) && preferido !== ALL_OFFICES_ID) {
    if (await usuarioTemAcessoAoOffice(db, lawyer.id, preferido)) {
      officeId = preferido
    }
  }

  // office_id do perfil só vale se o usuário ainda for membro desse escritório
  if (!officeId && lawyer.office_id) {
    const { data: memAtivo } = await db
      .from('office_members')
      .select('office_id')
      .eq('lawyer_id', lawyer.id)
      .eq('office_id', lawyer.office_id)
      .maybeSingle()
    if (memAtivo?.office_id) {
      officeId = lawyer.office_id
    }
  }

  if (!officeId) {
    officeId = await primeiroOfficeDoMembro(db, lawyer.id)
    // Sincroniza quando nulo ou apontava para office sem membership
    if (officeId && officeId !== lawyer.office_id) {
      const { error: syncErr } = await db
        .from('lawyers')
        .update({ office_id: officeId, office_role: lawyer.office_role || 'member' })
        .eq('id', lawyer.id)
      if (syncErr) {
        console.error(
          '[obterPerfilAdvogado] sync office_id:',
          syncErr.code || syncErr.message,
        )
      } else {
        lawyer = { ...lawyer, office_id: officeId, office_role: lawyer.office_role || 'member' }
      }
    }
  }

  const office = officeId ? await carregarOffice(db, officeId) : null

  const selfieAssinada = await resolverSelfieUrlParaExibicao(db, lawyer.selfie_url)
  if (selfieAssinada && selfieAssinada !== lawyer.selfie_url) {
    lawyer = { ...lawyer, selfie_url: selfieAssinada }
  }

  return { lawyer, officeId, office, created }
}
