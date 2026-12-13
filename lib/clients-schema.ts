/**
 * Schema canônico de `public.clients` (produção Supabase).
 *
 * Colunas principais:
 * id, lawyer_id, name, cpf, rg, birth_date, data_nascimento, estado_civil,
 * cpf_crianca, phone, whatsapp, email, profession, zone, cep, address, rua,
 * numero, bairro, city, state, notes, observacoes_relevantes, sexo, status,
 * tipo_beneficio, status, created_at, ultimo_contato, lembrete_enviado_em
 *
 * Pendentes MODELOS (soft-fail até migration 20261231_MODELOS_base):
 * nacionalidade, rg_orgao_emissor, rg_uf, complemento, sabe_assinar,
 * rogado_*, representante_*, curatela
 *
 * Aliases de UI (não são colunas): nome, telefone, stage, etapa_funil, last_contact_at…
 * `etapa_funil` / `arquivado` / `stage` — não selecionar até confirmados em schema-producao.
 */

/** Só colunas tipadas em database.types (clients). Aliases legados ficam no normalize. */
export const CLIENTS_COLUMNS =
  'id, lawyer_id, office_id, assigned_lawyer_id, name, cpf, rg, birth_date, email, phone, whatsapp, profession, status, zone, sexo, cep, address, rua, numero, bairro, city, state, notes, observacoes_relevantes, tipo_beneficio, stage, created_at, updated_at' as const

export const CLIENTS_SELECT_SAFE = CLIENTS_COLUMNS

/** @deprecated use CLIENTS_SELECT_SAFE */
export const CLIENTS_SELECT_PT = CLIENTS_SELECT_SAFE

/** @deprecated use CLIENTS_SELECT_SAFE */
export const CLIENTS_SELECT_EN = CLIENTS_SELECT_SAFE

/** Valores canônicos de `clients.status` (CHECK no banco). */
export const STATUS_ATIVO = 'active'
export const STATUS_ARQUIVADO = 'archived'

export type ClienteNormalizado = Record<string, unknown> & {
  id: string
  name: string
  nome: string
  cpf: string
  phone: string
  telefone: string
  email: string
  /** Alias de UI do funil (sem coluna persistida confirmada). */
  stage: string
  etapa_funil: string
  /** Espelha o banco: 'active' | 'archived'. */
  status: 'active' | 'archived'
  /** Derivado de `status` — não é coluna. */
  arquivado: boolean
  address: string
  rua: string
  numero: string
  bairro: string
  city: string
  state: string
  zone: string
  cep: string
  /** Sexo da parte autora: 'masculino' | 'feminino' | ''. */
  sexo: string
  /** Data de nascimento (coluna nova); fallback birth_date. */
  data_nascimento?: string | null
  birth_date?: string | null
  estado_civil?: string | null
  cpf_crianca?: string | null
  last_contact_at: string | null
  ultimo_contato: string | null
  lembrete_enviado_em: string | null
  tipo_beneficio: string | null
  /** Contexto interno — não alimenta a petição da IA. */
  observacoes_relevantes?: string | null
  lawyer_id?: string | null
  created_at?: string | null
}

function zonaUi(v: unknown): string {
  if (v === true || v === 'rural' || v === 'Rural') return 'rural'
  if (v === false || v === 'urban' || v === 'urbano' || v === 'Urbano') return 'urban'
  if (typeof v === 'string' && v.trim()) return v.trim().toLowerCase()
  return 'rural'
}

/** Normaliza qualquer valor legado para o CHECK do banco. */
export function normalizeStatusToDb(status: unknown): 'active' | 'archived' {
  const s = String(status ?? '').toLowerCase().trim()
  if (s === 'archived' || s === 'arquivado') return STATUS_ARQUIVADO
  // ativo, active, inativo, inactive, vazio ou qualquer outro → active
  return STATUS_ATIVO
}

export function isStatusArquivado(status: unknown): boolean {
  return normalizeStatusToDb(status) === STATUS_ARQUIVADO
}

export function isStatusAtivo(status: unknown): boolean {
  return normalizeStatusToDb(status) === STATUS_ATIVO
}

/** Une linha do banco num objeto estável para a UI. */
export function normalizeCliente(row: Record<string, unknown> | null | undefined): ClienteNormalizado {
  const r = row ?? {}
  const statusDb = normalizeStatusToDb(r.status)
  const arquivado = statusDb === STATUS_ARQUIVADO || r.arquivado === true || r.arquivado === 'true'
  const nome = String(r.name ?? '')
  const telefone = String(r.phone ?? '')
  const zone = zonaUi(r.zone)
  const ultimo = (r.ultimo_contato ?? null) as string | null
  const address = String(r.address ?? '')
  const ruaDb = String(r.rua ?? r.logradouro ?? '').trim()
  const numero = String(r.numero ?? '').trim()
  const bairro = String(r.bairro ?? '').trim()
  // Sem campos estruturados: usa address legado como rua
  const rua = ruaDb || (!numero && !bairro ? address : '')
  const etapa =
    String(r.stage ?? r.etapa_funil ?? '').trim() || 'atendimento_triagem'
  const tipoBeneficio = String(r.tipo_beneficio ?? r.benefit_type ?? '').trim() || null

  return {
    ...r,
    id: String(r.id ?? ''),
    name: nome,
    nome,
    cpf: String(r.cpf ?? ''),
    phone: telefone,
    telefone,
    email: String(r.email ?? ''),
    stage: etapa,
    etapa_funil: etapa,
    status: arquivado ? STATUS_ARQUIVADO : STATUS_ATIVO,
    arquivado,
    address,
    rua,
    numero,
    bairro,
    city: String(r.city ?? ''),
    state: String(r.state ?? ''),
    zone,
    cep: String(r.cep ?? ''),
    sexo: String(r.sexo ?? r.genero ?? '').trim().toLowerCase(),
    last_contact_at: ultimo,
    ultimo_contato: ultimo,
    lembrete_enviado_em: (r.lembrete_enviado_em as string | null) ?? null,
    tipo_beneficio: tipoBeneficio,
    observacoes_relevantes: String(r.observacoes_relevantes ?? ''),
    lawyer_id: (r.lawyer_id as string | null) ?? null,
    created_at: (r.created_at as string | null) ?? null,
    whatsapp: String(r.whatsapp ?? telefone ?? ''),
    profession: String(r.profession ?? ''),
    notes: String(r.notes ?? ''),
    rg: String(r.rg ?? ''),
    birth_date: (r.birth_date as string | null) ?? null,
  }
}

type Supa = {
  from: (t: string) => any
}

export async function fetchClientsByLawyer(
  supabase: Supa,
  lawyerId: string,
): Promise<ClienteNormalizado[]> {
  try {
    const attempts = [
      CLIENTS_SELECT_SAFE,
      CLIENTS_COLUMNS.replace(/, observacoes_relevantes/, ''),
      CLIENTS_COLUMNS.replace(/, observacoes_relevantes/, '').replace(
        /, tipo_beneficio/,
        '',
      ),
      CLIENTS_COLUMNS.replace(/, observacoes_relevantes/, '')
        .replace(/, tipo_beneficio/, '')
        .replace(/, sexo/, ''),
      '*',
    ] as const
    for (const cols of attempts) {
      const { data, error } = await supabase
        .from('clients')
        .select(cols as string)
        .eq('lawyer_id', lawyerId)
        .order('created_at', { ascending: false })

      if (!error) {
        return ((data as unknown as Record<string, unknown>[]) || []).map(normalizeCliente)
      }
      console.warn('[clients] select falhou com cols:', cols, error.message)
    }
    return []
  } catch (err) {
    console.error('[clients] fetchClientsByLawyer catch:', err)
    return []
  }
}

/** Atualiza `clients.stage` e sincroniza `status` nas etapas finais. */
export function updateEtapaFunilPayload(destino: string): {
  stage: string
  status: 'active' | 'archived'
} {
  const stage = String(destino || '').trim() || 'atendimento_triagem'
  const arquivar = stage === 'concluido' || stage === 'protocolado'
  return { stage, ...updateArquivadoPayload(arquivar) }
}

/** Arquivamento via `status` (`active` | `archived`). */
export function updateArquivadoPayload(arquivado: boolean): { status: 'active' | 'archived' } {
  return { status: arquivado ? STATUS_ARQUIVADO : STATUS_ATIVO }
}

/** Payload de insert com somente colunas reais. */
export function buildClientInsertPayload(input: {
  lawyerId: string
  name: string
  cpf: string
  phone?: string
  whatsapp?: string
  email?: string
  profession?: string
  zone?: string
  cep?: string
  address?: string
  rua?: string
  numero?: string
  bairro?: string
  city?: string
  state?: string
  notes?: string
  rg?: string
  birth_date?: string | null
  sexo?: string | null
}): Record<string, unknown> {
  return {
    lawyer_id: input.lawyerId,
    name: input.name,
    cpf: input.cpf,
    rg: input.rg || null,
    birth_date: input.birth_date || null,
    phone: input.phone || '',
    whatsapp: input.whatsapp || input.phone || '',
    email: input.email || '',
    profession: input.profession || '',
    zone: input.zone || 'rural',
    cep: input.cep || '',
    address: input.address || '',
    rua: input.rua || '',
    numero: input.numero || '',
    bairro: input.bairro || '',
    city: input.city || '',
    state: input.state || '',
    notes: input.notes || '',
    sexo: input.sexo || null,
    status: STATUS_ATIVO,
  }
}
