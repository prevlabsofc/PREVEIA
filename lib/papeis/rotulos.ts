/**
 * Rótulos de papel/cargo para EXIBIÇÃO ao usuário.
 * Valores internos (dono, owner, ceo, office_roles.nome legado) NÃO mudam no banco.
 */

/** Rótulo único do responsável do escritório (offices.owner_id). */
export const ROTULO_SOCIO_FUNDADOR = 'Sócio fundador'
export const ROTULO_SOCIOS_FUNDADORES = 'Sócios fundadores'

/**
 * Nome ainda gravado pelos seeds/RPCs em office_roles.nome.
 * Usar só para lookup interno (roleIdPorNome) — nunca exibir cru.
 */
export const NOME_DB_CARGO_DONO = 'CEO / Dono'

const ALIASES_SOCIO_FUNDADOR = new Set([
  'ceo / dono',
  'ceo/dono',
  'ceo',
  'dono',
  'dono do escritório',
  'dono do escritorio',
  'proprietário',
  'proprietario',
  'owner',
  'sócio fundador',
  'socio fundador',
  'sócios fundadores',
  'socios fundadores',
])

/**
 * Mapa chave interna / nome legado → rótulo de UI.
 * Chaves em minúsculas.
 */
export const ROTULOS_PAPEL: Readonly<Record<string, string>> = {
  dono: ROTULO_SOCIO_FUNDADOR,
  owner: ROTULO_SOCIO_FUNDADOR,
  ceo: ROTULO_SOCIO_FUNDADOR,
  'ceo / dono': ROTULO_SOCIO_FUNDADOR,
  'ceo/dono': ROTULO_SOCIO_FUNDADOR,
  proprietario: ROTULO_SOCIO_FUNDADOR,
  'proprietário': ROTULO_SOCIO_FUNDADOR,
  'dono do escritório': ROTULO_SOCIO_FUNDADOR,
  'dono do escritorio': ROTULO_SOCIO_FUNDADOR,
  gestor: 'Gestor',
  advogado: 'Advogado',
  secretaria: 'Secretária',
  estagiario: 'Estagiário',
  socio: 'Sócio',
  member: 'Membro',
  membro: 'Membro',
}

/** True se o texto (chave ou nome legado) é o papel do responsável do escritório. */
export function parecePapelSocioFundador(
  nome: string | null | undefined,
): boolean {
  if (!nome) return false
  return ALIASES_SOCIO_FUNDADOR.has(nome.trim().toLowerCase())
}

/**
 * Converte chave interna ou nome legado → rótulo de UI.
 * Nomes customizados (não alias) passam intactos.
 */
export function rotuloPapel(valor: string | null | undefined): string {
  if (!valor) return ''
  const raw = valor.trim()
  if (!raw) return ''
  const key = raw.toLowerCase()
  const mapped = ROTULOS_PAPEL[key]
  if (mapped) return mapped
  if (parecePapelSocioFundador(raw)) return ROTULO_SOCIO_FUNDADOR
  return raw
}
