/** Normaliza CPF para só dígitos (comparação e unicidade). */
export function cpfDigitos(cpf: unknown): string {
  return String(cpf ?? '').replace(/\D/g, '')
}

export function cpfValido(cpf: unknown): boolean {
  const n = cpfDigitos(cpf)
  if (n.length !== 11 || /^(\d)\1+$/.test(n)) return false
  let s = 0
  for (let i = 0; i < 9; i++) s += parseInt(n[i], 10) * (10 - i)
  let r = (s * 10) % 11
  if (r === 10 || r === 11) r = 0
  if (r !== parseInt(n[9], 10)) return false
  s = 0
  for (let i = 0; i < 10; i++) s += parseInt(n[i], 10) * (11 - i)
  r = (s * 10) % 11
  if (r === 10 || r === 11) r = 0
  return r === parseInt(n[10], 10)
}

export function cpfMascarado(cpf: unknown): string {
  const n = cpfDigitos(cpf)
  if (n.length !== 11) return String(cpf ?? '')
  return `${n.slice(0, 3)}.***.***-${n.slice(9, 11)}`
}

export type ClienteCpfResumo = {
  id: string
  name: string | null
  cpf: string | null
  office_id?: string | null
  created_at?: string | null
  lawyer_id?: string | null
  status?: string | null
}

/**
 * Compara CPF ignorando máscara/pontuação.
 * Aceita linhas cujo `cpf` no banco ainda tenha formatação.
 */
export function mesmoCpf(a: unknown, b: unknown): boolean {
  const da = cpfDigitos(a)
  const db = cpfDigitos(b)
  return Boolean(da) && da === db
}

export type GrupoDuplicadoCpf = {
  office_id: string | null
  cpf_digits: string
  cpf_mascarado: string
  clientes: ClienteCpfResumo[]
}

/** Agrupa clientes com mesmo office_id + CPF (dígitos). */
export function agruparDuplicadosPorCpf(
  clientes: ClienteCpfResumo[],
  officeId?: string | null
): GrupoDuplicadoCpf[] {
  const map = new Map<string, ClienteCpfResumo[]>()
  for (const c of clientes) {
    const digits = cpfDigitos(c.cpf)
    if (!digits) continue
    if (officeId != null && officeId !== '' && c.office_id && c.office_id !== officeId) continue
    const oid = c.office_id ?? officeId ?? 'null'
    const key = `${oid}|${digits}`
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(c)
  }

  return [...map.entries()]
    .filter(([, list]) => list.length > 1)
    .map(([, list]) => {
      const sorted = [...list].sort((a, b) => {
        const ta = a.created_at ? Date.parse(a.created_at) : 0
        const tb = b.created_at ? Date.parse(b.created_at) : 0
        return ta - tb
      })
      const digits = cpfDigitos(sorted[0].cpf)
      return {
        office_id: sorted[0].office_id ?? officeId ?? null,
        cpf_digits: digits,
        cpf_mascarado: cpfMascarado(digits),
        clientes: sorted,
      }
    })
    .sort((a, b) => b.clientes.length - a.clientes.length || a.cpf_digits.localeCompare(b.cpf_digits))
}

/** Escolha padrão do principal: mais antigo; se empate, o que tiver nome. */
export function escolherPrincipalPadrao(clientes: ClienteCpfResumo[]): string | null {
  if (!clientes.length) return null
  const sorted = [...clientes].sort((a, b) => {
    const ta = a.created_at ? Date.parse(a.created_at) : Number.POSITIVE_INFINITY
    const tb = b.created_at ? Date.parse(b.created_at) : Number.POSITIVE_INFINITY
    if (ta !== tb) return ta - tb
    const na = (a.name || '').trim()
    const nb = (b.name || '').trim()
    if (na && !nb) return -1
    if (!na && nb) return 1
    return na.localeCompare(nb, 'pt-BR')
  })
  return sorted[0]?.id ?? null
}
