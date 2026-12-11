/**
 * Tipos e helpers do escritório institucional (tabela `offices`).
 */

export type OfficeMemberRole = 'dono' | 'gestor' | 'advogado'

export type Office = {
  id: string
  nome: string
  team_name?: string | null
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

export async function buscarCnpjBrasilApi(cnpj: string): Promise<BrasilApiCnpj | null> {
  const digits = cnpjSomenteDigitos(cnpj)
  if (digits.length !== 14) return null
  const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${digits}`)
  if (!res.ok) return null
  return (await res.json()) as BrasilApiCnpj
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
 * Mescla dados do escritório sobre o advogado para o cabeçalho.
 * Logo: escritório → fallback logo do advogado.
 * Contatos do cabeçalho vêm do escritório; OAB individual permanece no advogado (rodapé).
 */
export function mesclarAdvogadoComEscritorio<T extends Record<string, unknown>>(
  lawyer: T,
  office: Partial<Office> | null | undefined,
  matriz?: Partial<Office> | null | undefined,
): T & DadosEscritorioPeticao {
  const logoEscritorio = logoEscritorioComFallback(office, matriz)
  const logoAdvogado = String(lawyer.logo_url || '').trim()
  const emailIntimacao = String(office?.email_intimacao || '').trim()
  const telefone = String(office?.telefone || '').trim()
  const fonte = office || matriz

  return {
    ...lawyer,
    office_name:
      office?.nome || matriz?.nome || (lawyer.office_name as string) || (lawyer.name as string) || null,
    logo_url: logoEscritorio || logoAdvogado || null,
    email: emailIntimacao || (lawyer.email as string) || null,
    phone: telefone || (lawyer.phone as string) || null,
    whatsapp: telefone || (lawyer.whatsapp as string) || (lawyer.phone as string) || null,
    cidade: fonte?.cidade || (lawyer.cidade as string) || (lawyer.city as string) || null,
    estado: fonte?.uf || (lawyer.estado as string) || (lawyer.state as string) || null,
    oab_sociedade: office?.oab_sociedade || matriz?.oab_sociedade || null,
  }
}
