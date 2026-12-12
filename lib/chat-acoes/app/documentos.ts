import 'server-only'

/**
 * Busca e abertura de documentos/petições pelo chat.
 */

import { carregarMembrosEscritorio } from '@/lib/equipe'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'

export type DocumentoCard = {
  id: string
  title: string
  agentType: string | null
  tipoLabel: string
  createdAt: string
  clientId: string | null
  clientName: string | null
  autorNome: string | null
}

async function memberIds(
  supabase: ChatAcoesSupabase,
  userId: string,
  officeId: string | null,
): Promise<string[]> {
  const membros = await carregarMembrosEscritorio(
    supabase,
    userId,
    officeId ? [officeId] : null,
  )
  const ids = membros.map((m) => m.id)
  if (!ids.includes(userId)) ids.push(userId)
  return ids
}

export async function buscarDocumentosChat(
  supabase: ChatAcoesSupabase,
  userId: string,
  officeId: string | null,
  input: {
    cliente_id?: string | null
    cliente_nome?: string | null
    tipo?: string | null
    limite?: number | null
  },
): Promise<
  | {
      ok: true
      documentos: DocumentoCard[]
      clienteId: string | null
      clienteNome: string | null
      precisaEscolherCliente?: { id: string; nome: string }[]
      mensagem: string
    }
  | { ok: false; mensagem: string }
> {
  const ids = await memberIds(supabase, userId, officeId)
  const limite = Math.min(Math.max(Number(input.limite) || 10, 1), 30)
  let clienteId = input.cliente_id?.trim() || null
  const clienteNomeBusca = input.cliente_nome?.trim() || null
  const tipo = input.tipo?.trim().toLowerCase() || null

  if (!clienteId && clienteNomeBusca) {
    const { data: cli, error } = await supabase
      .from('clients')
      .select('id, name')
      .in('lawyer_id', ids)
      .ilike('name', `%${clienteNomeBusca}%`)
      .limit(8)

    if (error) return { ok: false, mensagem: error.message }
    const rows = (cli || []) as { id: string; name: string | null }[]
    if (rows.length === 1) {
      clienteId = String(rows[0]!.id)
    } else if (rows.length > 1) {
      return {
        ok: true,
        documentos: [],
        clienteId: null,
        clienteNome: clienteNomeBusca,
        precisaEscolherCliente: rows.map((r) => ({
          id: String(r.id),
          nome: String(r.name || 'Sem nome'),
        })),
        mensagem: `Encontrei mais de um cliente com “${clienteNomeBusca}”. Qual deles?`,
      }
    }
  }

  let q = supabase
    .from('documents')
    .select(
      'id, title, agent_type, client_id, client_name, created_at, lawyer_id, content, form_data',
    )
    .in('lawyer_id', ids)
    .order('created_at', { ascending: false })
    .limit(limite * 3)

  if (clienteId) q = q.eq('client_id', clienteId)

  const { data, error } = await q
  if (error) return { ok: false, mensagem: error.message }

  const lawyerIds = Array.from(
    new Set((data || []).map((d) => String((d as { lawyer_id?: string }).lawyer_id || ''))),
  ).filter(Boolean)
  const lawyers = new Map<string, string>()
  if (lawyerIds.length) {
    const { data: laws } = await supabase
      .from('lawyers')
      .select('id, name')
      .in('id', lawyerIds)
    for (const l of laws || []) {
      lawyers.set(String((l as { id: string }).id), String((l as { name?: string | null }).name || ''))
    }
  }

  let rows = (data || []) as Record<string, unknown>[]
  if (tipo) {
    rows = rows.filter((d) => {
      const blob = `${d.agent_type || ''} ${d.title || ''}`.toLowerCase()
      return blob.includes(tipo)
    })
  }
  if (!clienteId && clienteNomeBusca) {
    const n = clienteNomeBusca.toLowerCase()
    rows = rows.filter((d) => String(d.client_name || '').toLowerCase().includes(n))
  }

  rows = rows.slice(0, limite)

  const documentos: DocumentoCard[] = rows.map((d) => ({
    id: String(d.id),
    title: String(d.title || d.agent_type || 'Documento'),
    agentType: d.agent_type ? String(d.agent_type) : null,
    tipoLabel: String(d.agent_type || 'Petição'),
    createdAt: String(d.created_at),
    clientId: d.client_id ? String(d.client_id) : null,
    clientName: d.client_name ? String(d.client_name) : null,
    autorNome: lawyers.get(String(d.lawyer_id)) || null,
  }))

  const nomeResolvido =
    clienteNomeBusca ||
    documentos.find((d) => d.clientName)?.clientName ||
    null

  return {
    ok: true,
    documentos,
    clienteId,
    clienteNome: nomeResolvido,
    mensagem: documentos.length
      ? `Encontrei ${documentos.length} documento(s)${nomeResolvido ? ` de ${nomeResolvido}` : ''}.`
      : 'Nenhum documento encontrado com esses filtros.',
  }
}

export async function abrirDocumentoChat(
  supabase: ChatAcoesSupabase,
  userId: string,
  officeId: string | null,
  documentoId: string,
): Promise<
  | {
      ok: true
      documento: {
        id: string
        title: string
        agentType: string | null
        clientId: string | null
        clientName: string | null
        createdAt: string
        trecho: string
        href: string
      }
    }
  | { ok: false; mensagem: string }
> {
  const id = documentoId.trim()
  if (!id) return { ok: false, mensagem: 'Informe o id do documento.' }

  const ids = await memberIds(supabase, userId, officeId)
  const { data, error } = await supabase
    .from('documents')
    .select(
      'id, title, agent_type, client_id, client_name, created_at, lawyer_id, content',
    )
    .eq('id', id)
    .in('lawyer_id', ids)
    .maybeSingle()

  if (error) return { ok: false, mensagem: error.message }
  if (!data) return { ok: false, mensagem: 'Documento não encontrado ou sem permissão.' }

  const row = data as Record<string, unknown>
  const content = String(row.content || '')

  return {
    ok: true,
    documento: {
      id: String(row.id),
      title: String(row.title || row.agent_type || 'Documento'),
      agentType: row.agent_type ? String(row.agent_type) : null,
      clientId: row.client_id ? String(row.client_id) : null,
      clientName: row.client_name ? String(row.client_name) : null,
      createdAt: String(row.created_at),
      trecho: content.slice(0, 2500),
      href: `/documentos/${row.id}`,
    },
  }
}
