import { cpfDigitos } from '@/lib/clientes-cpf'

/** Remove acentos para busca case-insensitive. */
export function normalizarBuscaTexto(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

/** Title Case para exibição (não persiste). */
export function nomeTitleCase(nome: string | null | undefined): string {
  const raw = String(nome || '').trim()
  if (!raw) return ''
  return raw
    .toLocaleLowerCase('pt-BR')
    .split(/\s+/)
    .map((parte) => {
      if (!parte) return parte
      // Mantém conectores comuns em minúsculo (exceto no início).
      if (/^(d[aeo]s?|e)$/i.test(parte)) return parte.toLocaleLowerCase('pt-BR')
      return parte.charAt(0).toLocaleUpperCase('pt-BR') + parte.slice(1)
    })
    .join(' ')
}

/**
 * CPF parcial no formato ***.123.456-** (meio visível).
 * Aceita dígitos ou máscara; se incompleto, devolve o que couber.
 */
export function cpfParcialMeio(cpf: unknown): string {
  const n = cpfDigitos(cpf)
  if (n.length < 6) return n ? `***.${n}` : ''
  if (n.length < 9) return `***.${n.slice(3, 6)}.${n.slice(6)}`
  // 11 dígitos (ou mais truncados): ***.123.456-**
  return `***.${n.slice(3, 6)}.${n.slice(6, 9)}-**`
}

export function cidadeUfLabel(
  city: string | null | undefined,
  state: string | null | undefined,
): string {
  const c = String(city || '').trim()
  const u = String(state || '').trim().toUpperCase()
  if (c && u) return `${c}/${u}`
  if (c) return c
  if (u) return u
  return ''
}

export type ClienteComboboxItem = {
  id: string
  name: string
  cpf: string | null
  city: string | null
  state: string | null
  ultimo_contato?: string | null
  /** Outros ids com o mesmo CPF no escritório. */
  duplicado_ids?: string[]
  duplicado?: boolean
}

export function itemComboboxDeLinha(
  row: Record<string, unknown>,
  duplicadoIds: string[] = [],
): ClienteComboboxItem {
  const id = String(row.id || '')
  const outros = duplicadoIds.filter((x) => x && x !== id)
  return {
    id,
    name: String(row.name || ''),
    cpf: row.cpf != null ? String(row.cpf) : null,
    city: row.city != null ? String(row.city) : null,
    state: row.state != null ? String(row.state) : null,
    ultimo_contato:
      row.ultimo_contato != null ? String(row.ultimo_contato) : null,
    duplicado: outros.length > 0,
    duplicado_ids: outros,
  }
}

/** Verifica se o item casa com a busca (nome sem acento ou CPF só dígitos). */
export function clienteCasaComBusca(
  item: { name?: string | null; cpf?: string | null },
  q: string,
): boolean {
  const raw = q.trim()
  if (!raw) return true
  const dig = cpfDigitos(raw)
  if (dig.length >= 3 && /^\d[\d.\-\s]*$/.test(raw)) {
    return cpfDigitos(item.cpf).includes(dig)
  }
  const alvo = normalizarBuscaTexto(item.name || '')
  const termos = normalizarBuscaTexto(raw).split(/\s+/).filter(Boolean)
  return termos.every((t) => alvo.includes(t))
}
