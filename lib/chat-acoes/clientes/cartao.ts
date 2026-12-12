import 'server-only'

/**
 * Cartão resumido de cliente para resposta de ações do chat.
 */

import { cpfMascarado } from '@/lib/clientes-cpf'

export type CartaoClienteChat = {
  id: string
  name: string
  cpfMascarado: string
  phone: string | null
  whatsapp: string | null
  email: string | null
  city: string | null
  state: string | null
  profession: string | null
  /** Descrição do caso / benefício (notes ou observações). */
  caso: string | null
}

export function cartaoDeLinhaCliente(
  row: Record<string, unknown>,
): CartaoClienteChat {
  const caso =
    String(row.observacoes_relevantes || row.notes || '').trim() || null
  return {
    id: String(row.id || ''),
    name: String(row.name || '').trim() || 'Sem nome',
    cpfMascarado: cpfMascarado(row.cpf) || '—',
    phone: row.phone != null ? String(row.phone) : null,
    whatsapp: row.whatsapp != null ? String(row.whatsapp) : null,
    email: row.email != null ? String(row.email) : null,
    city: row.city != null ? String(row.city) : null,
    state: row.state != null ? String(row.state) : null,
    profession: row.profession != null ? String(row.profession) : null,
    caso,
  }
}

export function textoCartaoCliente(c: CartaoClienteChat): string {
  const partes = [
    c.name,
    `CPF ${c.cpfMascarado}`,
    c.phone ? `tel. ${c.phone}` : null,
    c.city && c.state ? `${c.city}/${c.state}` : c.city || c.state || null,
    c.caso ? `caso: ${c.caso.slice(0, 80)}` : null,
  ].filter(Boolean)
  return partes.join(' · ')
}
