/**
 * Carrega clientes respeitando escopo de escritório + view_all_clients.
 */

import {
  CLIENTS_COLUMNS,
  CLIENTS_SELECT_SAFE,
  normalizeCliente,
  type ClienteNormalizado,
} from '@/lib/clients-schema'
import {
  PERSONAL_OFFICE_ID,
  type AccessibleOffice,
  rotuloEscritorio,
} from '@/lib/office-scope'

type Supa = {
  from: (t: string) => any
}

export type ClienteComEscritorio = ClienteNormalizado & {
  office_id: string | null
  office_label: string
  is_personal: boolean
}

const CLIENTS_LIST_LIMIT = 500

const CLIENTS_SEM_STAGE = CLIENTS_COLUMNS.replace(/, stage/, '')

const SELECT_ATTEMPTS = [
  `${CLIENTS_SELECT_SAFE}, office_id`,
  // Produção pode não ter clients.stage ainda — tenta sem a coluna.
  `${CLIENTS_SEM_STAGE}, office_id`,
  `${CLIENTS_COLUMNS.replace(/, observacoes_relevantes/, '').replace(/, stage/, '')}, office_id`,
  'id, lawyer_id, name, cpf, phone, whatsapp, email, profession, zone, cep, address, city, state, status, created_at, office_id, import_id',
] as const

async function selectClients(
  supabase: Supa,
  apply: (q: any) => any,
): Promise<Record<string, unknown>[]> {
  for (const cols of SELECT_ATTEMPTS) {
    let q = supabase
      .from('clients')
      .select(cols as string)
      .order('created_at', { ascending: false })
      .limit(CLIENTS_LIST_LIMIT)
    q = apply(q)
    const { data, error } = await q
    if (!error) return (data as Record<string, unknown>[]) || []
    console.warn('[clients-scope] select:', cols, error.message)
  }
  return []
}

export async function fetchClientsByScope(
  supabase: Supa,
  opts: {
    userId: string
    officeIds: string[]
    includePersonal: boolean
    /** Sem view_all_clients → só próprios. */
    onlyOwn: boolean
    accessible: AccessibleOffice[]
  },
): Promise<ClienteComEscritorio[]> {
  const { userId, officeIds, includePersonal, onlyOwn, accessible } = opts
  const byId = new Map<string, Record<string, unknown>>()

  if (officeIds.length === 1) {
    const rows = await selectClients(supabase, (q) => {
      let x = q.eq('office_id', officeIds[0])
      if (onlyOwn) x = x.eq('lawyer_id', userId)
      return x
    })
    for (const r of rows) byId.set(String(r.id), r)
  } else if (officeIds.length > 1) {
    const rows = await selectClients(supabase, (q) => {
      let x = q.in('office_id', officeIds)
      if (onlyOwn) x = x.eq('lawyer_id', userId)
      return x
    })
    for (const r of rows) byId.set(String(r.id), r)
  }

  if (includePersonal || officeIds.length === 0) {
    const pessoais = await selectClients(supabase, (q) =>
      q.is('office_id', null).eq('lawyer_id', userId),
    )
    for (const r of pessoais) byId.set(String(r.id), r)
  }

  // Fallback legado: se nada veio por office_id, tenta só pelo lawyer (bases antigas)
  if (byId.size === 0 && officeIds.length === 0) {
    const rows = await selectClients(supabase, (q) => q.eq('lawyer_id', userId))
    for (const r of rows) byId.set(String(r.id), r)
  }

  return Array.from(byId.values())
    .map((row) => {
      const n = normalizeCliente(row)
      const oid = (row.office_id as string | null) ?? null
      return {
        ...n,
        office_id: oid,
        office_label: rotuloEscritorio(oid, accessible),
        is_personal: !oid,
      } satisfies ClienteComEscritorio
    })
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
}

/** Filtra por multi-seleção de escritórios (vazio = todos). */
export function filtrarPorEscritoriosSelecionados<
  T extends { office_id?: string | null },
>(rows: T[], selectedOfficeFilterIds: string[]): T[] {
  if (!selectedOfficeFilterIds.length) return rows
  const set = new Set(selectedOfficeFilterIds)
  return rows.filter((r) => {
    if (!r.office_id) return set.has(PERSONAL_OFFICE_ID)
    return set.has(r.office_id)
  })
}
