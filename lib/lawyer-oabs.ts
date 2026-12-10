/**
 * Helpers para OABs múltiplas do advogado e escolha automática na petição.
 */

export type LawyerOab = {
  id: string
  lawyer_id: string
  numero: string
  uf: string
  tipo: 'principal' | 'suplementar'
  is_principal: boolean
  created_at?: string
}

export type OabEscolhida = {
  id?: string
  numero: string
  uf: string
  /** true se veio de OAB na mesma UF do cliente */
  matchUfCliente: boolean
  /** true se caiu na principal por falta de OAB na UF do cliente */
  usouPrincipalFallback: boolean
}

/** Normaliza UF para comparação. */
export function normalizarUfOab(uf: string | null | undefined): string {
  return String(uf || '').trim().toUpperCase()
}

/**
 * Escolhe a OAB para a petição:
 * 1) OAB na UF do cliente (se existir)
 * 2) OAB principal
 * 3) Primeira da lista / legado
 */
export function escolherOabParaPeticao(
  oabs: LawyerOab[] | null | undefined,
  ufCliente: string | null | undefined,
  legado?: { oab_number?: string | null; oab_uf?: string | null },
): OabEscolhida | null {
  const lista = Array.isArray(oabs) ? oabs : []
  const uf = normalizarUfOab(ufCliente)

  if (lista.length > 0) {
    if (uf) {
      const naUf = lista.find((o) => normalizarUfOab(o.uf) === uf)
      if (naUf) {
        return {
          id: naUf.id,
          numero: String(naUf.numero || '').trim(),
          uf: normalizarUfOab(naUf.uf),
          matchUfCliente: true,
          usouPrincipalFallback: false,
        }
      }
    }
    const principal =
      lista.find((o) => o.is_principal || o.tipo === 'principal') || lista[0]
    return {
      id: principal.id,
      numero: String(principal.numero || '').trim(),
      uf: normalizarUfOab(principal.uf),
      matchUfCliente: false,
      usouPrincipalFallback: Boolean(uf) && lista.every((o) => normalizarUfOab(o.uf) !== uf),
    }
  }

  const num = String(legado?.oab_number || '').trim()
  const oabUf = normalizarUfOab(legado?.oab_uf)
  if (!num && !oabUf) return null
  return {
    numero: num,
    uf: oabUf,
    matchUfCliente: Boolean(uf) && oabUf === uf,
    usouPrincipalFallback: Boolean(uf) && oabUf !== uf,
  }
}

export function temOabNaUf(
  oabs: LawyerOab[] | null | undefined,
  uf: string | null | undefined,
  legado?: { oab_number?: string | null; oab_uf?: string | null },
): boolean {
  const u = normalizarUfOab(uf)
  if (!u) return false
  const lista = Array.isArray(oabs) ? oabs : []
  if (lista.some((o) => normalizarUfOab(o.uf) === u)) return true
  return normalizarUfOab(legado?.oab_uf) === u && Boolean(String(legado?.oab_number || '').trim())
}

export function formatarOabLabel(o: { numero?: string | null; uf?: string | null; is_principal?: boolean }): string {
  const num = String(o.numero || '').trim()
  const uf = normalizarUfOab(o.uf)
  const base = uf ? `OAB/${uf} ${num}` : `OAB ${num}`
  return o.is_principal ? `${base} (principal)` : base
}

/** Aviso quando o advogado não tem inscrição na UF do cliente. */
export function avisoOabUfAusente(ufCliente: string | null | undefined): string | null {
  const uf = normalizarUfOab(ufCliente)
  if (!uf) return null
  return `Você não tem OAB em ${uf}. Confirme se pode atuar nesse estado.`
}
