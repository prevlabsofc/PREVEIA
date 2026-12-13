/**
 * Tipos e helpers do escritório institucional (tabela `offices`).
 */

export type OfficeMemberRole = 'dono' | 'gestor' | 'advogado'

/** Como o dono atua: sozinho (timbre = dados do advogado) ou com escritório. */
export type TipoAtuacao = 'autonomo' | 'escritorio'

export type Office = {
  id: string
  nome: string
  team_name?: string | null
  /** Frase/resumo opcional no topo da sidebar (até ~60 chars). */
  descricao_curta?: string | null
  cnpj: string | null
  oab_sociedade: string | null
  logo_url: string | null
  cep: string | null
  logradouro: string | null
  numero: string | null
  complemento: string | null
  bairro: string | null
  cidade: string | null
  uf: string | null
  email_intimacao: string | null
  email_comercial: string | null
  telefone: string | null
  created_at?: string
  owner_id: string
  parent_office_id?: string | null
  is_active?: boolean | null
  tipo_atuacao?: TipoAtuacao | null
  onboarding_escritorio_concluido?: boolean | null
  herda_modelos_matriz?: boolean | null
  herda_checklists_matriz?: boolean | null
  /** Tarefa D — card Sobre (migration 20270108_D) */
  sobre_slogan?: string | null
  sobre_texto?: string | null
  sobre_areas?: string[] | null
  sobre_exibir?: boolean | null
}

export function normalizarTipoAtuacao(
  v: string | null | undefined,
): TipoAtuacao {
  return v === 'escritorio' ? 'escritorio' : 'autonomo'
}

/** Nome inicial, editável depois em Configurações. Ex.: "Escritório de Maria da Silva". */
export function nomePadraoEscritorio(nomePessoa: string | null | undefined): string {
  const nome = String(nomePessoa || '').trim()
  if (!nome) return 'Escritório'
  return `Escritório de ${nome}`
}

/** Evita o layout devolver o usuário a /onboarding depois que ele já escolheu o tipo. */
export const ATUACAO_ESCOLHIDA_SESSION_KEY = 'marple_atuacao_escolhida'
const PENDENTE_ONBOARDING_ATUACAO_KEY = 'marple_pendente_onboarding_atuacao'

export function marcarPendenteOnboardingAtuacao(): void {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.setItem(PENDENTE_ONBOARDING_ATUACAO_KEY, '1')
  } catch {
    /* ignore */
  }
}

export function temPendenteOnboardingAtuacao(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return sessionStorage.getItem(PENDENTE_ONBOARDING_ATUACAO_KEY) === '1'
  } catch {
    return false
  }
}

export function marcarAtuacaoEscolhidaNestaSessao(): void {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.setItem(ATUACAO_ESCOLHIDA_SESSION_KEY, '1')
    sessionStorage.removeItem(PENDENTE_ONBOARDING_ATUACAO_KEY)
  } catch {
    /* ignore */
  }
}

export function atuacaoEscolhidaNestaSessao(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return sessionStorage.getItem(ATUACAO_ESCOLHIDA_SESSION_KEY) === '1'
  } catch {
    return false
  }
}

export function isTipoAutonomo(
  office: Partial<Office> | null | undefined,
  lawyerAtuoSemSociedade?: boolean | null,
): boolean {
  if (office?.tipo_atuacao) return normalizarTipoAtuacao(office.tipo_atuacao) === 'autonomo'
  return lawyerAtuoSemSociedade === true
}

export type OfficeMember = {
  office_id: string
  lawyer_id: string
  role: OfficeMemberRole
  role_id?: string | null
  created_at?: string
}

/** office_role legado em lawyers ↔ role em office_members */
export function officeRoleToLegacy(role: OfficeMemberRole): 'owner' | 'member' {
  return role === 'dono' || role === 'gestor' ? 'owner' : 'member'
}

export function legacyToOfficeRole(role: string | null | undefined): OfficeMemberRole {
  if (role === 'owner' || role === 'dono') return 'dono'
  if (role === 'gestor') return 'gestor'
  return 'advogado'
}

export function isGestaoRole(role: OfficeMemberRole | string | null | undefined): boolean {
  return role === 'dono' || role === 'gestor' || role === 'owner'
}

/** URL padrão Marple (/logo.png) não deve aparecer como logo do escritório. */
export function logoEscritorioUsuario(url: string | null | undefined): string {
  const u = String(url || '').trim()
  if (!u) return ''
  if (/\/logo\.png(\?|$)/i.test(u) || u === '/logo.png') return ''
  return u
}

/** Logo do sub; se vazio, usa o da matriz. */
export function logoEscritorioComFallback(
  office: Partial<Office> | null | undefined,
  matriz: Partial<Office> | null | undefined,
): string | null {
  const logoSub = String(office?.logo_url || '').trim()
  if (logoSub) return logoSub
  const logoMatriz = String(matriz?.logo_url || '').trim()
  return logoMatriz || null
}

export function mascaraCNPJ(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 14)
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2')
}

export function cnpjSomenteDigitos(valor: string): string {
  return valor.replace(/\D/g, '').slice(0, 14)
}

export type BrasilApiCnpj = {
  razao_social?: string
  nome_fantasia?: string
  cep?: string
  logradouro?: string
  numero?: string
  complemento?: string
  bairro?: string
  municipio?: string
  uf?: string
  ddd_telefone_1?: string
  email?: string
}

/** Dados normalizados do lookup CNPJ (BrasilAPI → ReceitaWS). */
export type CnpjConsultaDados = {
  razao_social: string
  nome_fantasia: string
  cep: string
  logradouro: string
  numero: string
  complemento: string
  bairro: string
  municipio: string
  uf: string
  telefone: string
  email: string
  fonte?: 'brasilapi' | 'receitaws'
}

/**
 * Consulta CNPJ via API interna (BrasilAPI com fallback ReceitaWS).
 * Retorna null se não encontrado / falha de rede.
 */
export async function buscarCnpj(cnpj: string): Promise<CnpjConsultaDados | null> {
  const digits = cnpjSomenteDigitos(cnpj)
  if (digits.length !== 14) return null
  try {
    const res = await fetch(`/api/cnpj/${digits}`)
    if (res.status === 404) return null
    if (!res.ok) return null
    return (await res.json()) as CnpjConsultaDados
  } catch {
    return null
  }
}

/** @deprecated Preferir `buscarCnpj` (com fallback ReceitaWS). */
export async function buscarCnpjBrasilApi(cnpj: string): Promise<BrasilApiCnpj | null> {
  const data = await buscarCnpj(cnpj)
  if (!data) return null
  return {
    razao_social: data.razao_social,
    nome_fantasia: data.nome_fantasia,
    cep: data.cep,
    logradouro: data.logradouro,
    numero: data.numero,
    complemento: data.complemento,
    bairro: data.bairro,
    municipio: data.municipio,
    uf: data.uf,
    ddd_telefone_1: data.telefone,
    email: data.email,
  }
}

/** Campos do escritório usados no cabeçalho da petição. */
export type DadosEscritorioPeticao = {
  office_name?: string | null
  logo_url?: string | null
  email?: string | null
  phone?: string | null
  whatsapp?: string | null
  cidade?: string | null
  estado?: string | null
  oab_sociedade?: string | null
}

/**
 * Mescla dados do escritório sobre o advogado para o cabeçalho/rodapé da petição.
 * - autonomo: nome/logo/contatos/endereço do advogado (sem OAB sociedade).
 * - escritorio: nome/logo/endereço do escritório + contatos; OAB individual fica na assinatura.
 */
export function mesclarAdvogadoComEscritorio<T extends Record<string, unknown>>(
  lawyer: T,
  office: Partial<Office> | null | undefined,
  matriz?: Partial<Office> | null | undefined,
): T & DadosEscritorioPeticao {
  const autonomo = isTipoAutonomo(
    office,
    (lawyer as { atuo_sem_sociedade?: boolean }).atuo_sem_sociedade,
  )
  const logoAdvogado = String(lawyer.logo_url || '').trim()
  const nomeAdvogado = String(lawyer.name || '').trim()

  const logoEscritorio = logoEscritorioComFallback(office, matriz)
  // Prioridade: offices.logo_url → lawyers.logo_url → sem logo (UI usa Marple)
  const logoPeticao = logoEscritorioUsuario(logoEscritorio) || logoEscritorioUsuario(logoAdvogado) || null

  if (autonomo) {
    const tel =
      String(lawyer.whatsapp || '').trim() ||
      String(lawyer.phone || '').trim() ||
      String(office?.telefone || '').trim()
    return {
      ...lawyer,
      office_name: nomeAdvogado || String(office?.nome || lawyer.office_name || '') || null,
      logo_url: logoPeticao,
      email: String(lawyer.email || office?.email_intimacao || '').trim() || null,
      phone: tel || null,
      whatsapp: tel || null,
      cidade:
        String(lawyer.endereco_cidade || lawyer.cidade || lawyer.city || office?.cidade || '').trim() ||
        null,
      estado:
        String(lawyer.endereco_uf || lawyer.estado || lawyer.state || office?.uf || '').trim() ||
        null,
      oab_sociedade: null,
    }
  }

  const emailIntimacao = String(office?.email_intimacao || '').trim()
  const telefone = String(office?.telefone || '').trim()
  const fonte = office || matriz

  return {
    ...lawyer,
    office_name:
      office?.nome || matriz?.nome || (lawyer.office_name as string) || nomeAdvogado || null,
    logo_url: logoPeticao,
    email: emailIntimacao || (lawyer.email as string) || null,
    phone: telefone || (lawyer.phone as string) || null,
    whatsapp: telefone || (lawyer.whatsapp as string) || (lawyer.phone as string) || null,
    cidade: fonte?.cidade || (lawyer.cidade as string) || (lawyer.city as string) || null,
    estado: fonte?.uf || (lawyer.estado as string) || (lawyer.state as string) || null,
    oab_sociedade: office?.oab_sociedade || matriz?.oab_sociedade || null,
  }
}
