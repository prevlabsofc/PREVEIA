import { cpfDigitos } from '@/lib/clientes-cpf'
import {
  clienteCasaComBusca,
  itemComboboxDeLinha,
  normalizarBuscaTexto,
  type ClienteComboboxItem,
} from '@/lib/cliente-combobox'
import { sanitizarCliente } from '@/lib/permissions/clientes'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import type { PostgrestError } from '@supabase/supabase-js'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const PAGE_SIZE_DEFAULT = 50
const PAGE_SIZE_MAX = 100
const RECENT_TASKS_LIMIT = 250
const FETCH_CAP = 4000

function rpcAusente(erro: PostgrestError | null): boolean {
  return erro?.code === 'PGRST202' || erro?.code === '42883'
}

function parsePage(raw: string | null): number {
  const n = Number.parseInt(raw || '1', 10)
  return Number.isFinite(n) && n > 0 ? n : 1
}

function parseLimit(raw: string | null): number {
  const n = Number.parseInt(raw || String(PAGE_SIZE_DEFAULT), 10)
  if (!Number.isFinite(n) || n < 1) return PAGE_SIZE_DEFAULT
  return Math.min(n, PAGE_SIZE_MAX)
}

type LinhaCliente = Record<string, unknown> & {
  id: string
  name?: string | null
  cpf?: string | null
  city?: string | null
  state?: string | null
  ultimo_contato?: string | null
  office_id?: string | null
  lawyer_id?: string | null
  status?: string | null
  created_at?: string | null
  arquivado?: boolean | string | null
}

async function carregarLinhas(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  acesso: { officeId: string | null; acessoTotal: boolean; legado: boolean },
  userId: string,
): Promise<LinhaCliente[]> {
  const { data, error } = await supabase.rpc('clientes_visiveis')

  if (error && rpcAusente(error) && acesso.legado) {
    let q = supabase
      .from('clients')
      .select(
        'id, name, cpf, city, state, ultimo_contato, office_id, lawyer_id, status, created_at',
      )
      .order('name', { ascending: true })
      .limit(FETCH_CAP)
    if (acesso.officeId) q = q.eq('office_id', acesso.officeId)
    else q = q.eq('lawyer_id', userId)
    const legado = await q
    if (legado.error) throw new Error(legado.error.message)
    return (legado.data as LinhaCliente[]) || []
  }

  if (error) throw new Error(error.message || 'erro_consulta')

  const linhas = (data as Record<string, unknown>[]) || []
  return linhas.map((linha) => {
    const limpo = sanitizarCliente(
      linha,
      acesso.acessoTotal && linha.acesso_total !== false,
    ) as LinhaCliente
    return {
      ...limpo,
      id: String(limpo.id || linha.id || ''),
      name: limpo.name ?? (linha.name as string | null) ?? null,
      cpf: limpo.cpf ?? (linha.cpf as string | null) ?? null,
      city: limpo.city ?? (linha.city as string | null) ?? null,
      state: limpo.state ?? (linha.state as string | null) ?? null,
      ultimo_contato:
        limpo.ultimo_contato ?? (linha.ultimo_contato as string | null) ?? null,
      office_id: (linha.office_id as string | null) ?? null,
      lawyer_id: (linha.lawyer_id as string | null) ?? null,
      status: (linha.status as string | null) ?? null,
      created_at: (linha.created_at as string | null) ?? null,
    }
  })
}

async function idsRecentesDeTarefas(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  acesso: { officeId: string | null },
  userId: string,
): Promise<string[]> {
  let q = supabase
    .from('tasks')
    .select('cliente_id, created_at')
    .not('cliente_id', 'is', null)
    .order('created_at', { ascending: false })
    .limit(RECENT_TASKS_LIMIT)

  if (acesso.officeId) q = q.eq('office_id', acesso.officeId)
  else q = q.eq('criado_por', userId)

  const { data, error } = await q
  if (error) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const row of data || []) {
    const id = String((row as { cliente_id?: string }).cliente_id || '')
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

function mapaDuplicados(linhas: LinhaCliente[]): Map<string, string[]> {
  const byCpf = new Map<string, string[]>()
  for (const c of linhas) {
    const dig = cpfDigitos(c.cpf)
    if (!dig || dig.length < 11) continue
    // CPF mascarado (restrito) não entra no agrupamento por dígitos completos.
    if (dig.includes('*') || /x/i.test(String(c.cpf || ''))) continue
    if (!byCpf.has(dig)) byCpf.set(dig, [])
    byCpf.get(dig)!.push(String(c.id))
  }
  const out = new Map<string, string[]>()
  for (const ids of byCpf.values()) {
    if (ids.length < 2) continue
    for (const id of ids) out.set(id, ids)
  }
  return out
}

function ordenar(
  linhas: LinhaCliente[],
  recentOrder: Map<string, number>,
): LinhaCliente[] {
  return [...linhas].sort((a, b) => {
    const ra = recentOrder.has(a.id) ? recentOrder.get(a.id)! : Number.POSITIVE_INFINITY
    const rb = recentOrder.has(b.id) ? recentOrder.get(b.id)! : Number.POSITIVE_INFINITY
    if (ra !== rb) return ra - rb

    const ta = a.ultimo_contato ? Date.parse(String(a.ultimo_contato)) : 0
    const tb = b.ultimo_contato ? Date.parse(String(b.ultimo_contato)) : 0
    if (ta !== tb) return tb - ta

    return normalizarBuscaTexto(a.name || '').localeCompare(
      normalizarBuscaTexto(b.name || ''),
      'pt-BR',
    )
  })
}

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { sessao, acesso } = contexto
  const url = new URL(req.url)
  const q = (url.searchParams.get('q') || '').trim()
  const page = parsePage(url.searchParams.get('page'))
  const limit = parseLimit(url.searchParams.get('limit'))
  const onlyId = (url.searchParams.get('id') || '').trim()
  const restrictRaw = (url.searchParams.get('ids') || '').trim()
  const restrictIds = restrictRaw
    ? new Set(restrictRaw.split(',').map((s) => s.trim()).filter(Boolean))
    : null

  let linhas: LinhaCliente[]
  try {
    linhas = await carregarLinhas(sessao.supabase, acesso, sessao.user.id)
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro_consulta'
    return Response.json({ error: 'erro_consulta', detalhe: msg }, { status: 500 })
  }

  // Arquivados fora da lista padrão do seletor.
  linhas = linhas.filter((c) => {
    const st = String(c.status || '').toLowerCase()
    return st !== 'archived' && st !== 'arquivado' && c.arquivado !== true
  })

  if (onlyId) {
    const row = linhas.find((c) => c.id === onlyId)
    const dups = mapaDuplicados(linhas)
    const item = row
      ? itemComboboxDeLinha(row, dups.get(row.id) || [])
      : null
    return Response.json(
      { cliente: item, clientes: item ? [item] : [], page: 1, limit, hasMore: false, total: item ? 1 : 0 },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  }

  if (restrictIds) {
    linhas = linhas.filter((c) => restrictIds.has(c.id))
  }

  if (q) {
    linhas = linhas.filter((c) => clienteCasaComBusca(c, q))
  }

  const recentIds = await idsRecentesDeTarefas(
    sessao.supabase,
    acesso,
    sessao.user.id,
  )
  const recentOrder = new Map(recentIds.map((id, i) => [id, i]))
  const ordenadas = ordenar(linhas, recentOrder)
  const dups = mapaDuplicados(ordenadas)

  const total = ordenadas.length
  const start = (page - 1) * limit
  const slice = ordenadas.slice(start, start + limit)
  const clientes: ClienteComboboxItem[] = slice.map((row) =>
    itemComboboxDeLinha(row, dups.get(row.id) || []),
  )

  return Response.json(
    {
      clientes,
      page,
      limit,
      hasMore: start + limit < total,
      total,
      q,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
