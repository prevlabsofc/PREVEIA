/**
 * Slug público do perfil do advogado — gerado pelo nome (sem espaços/barras).
 * Ex.: "João Silva" → "joao-silva"
 */

export function slugifyNomeAdvogado(nome: string | null | undefined): string {
  return String(nome || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

/** Caminho relativo do perfil público. */
export function pathPerfilAdvogado(nome: string | null | undefined, fallbackOab?: string | null): string {
  const slug = slugifyNomeAdvogado(nome)
  if (slug) return `/advogado/${slug}`
  const oab = String(fallbackOab || '').replace(/\//g, '-').trim()
  return oab ? `/advogado/${oab}` : '/advogados'
}
