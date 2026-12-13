import type { SupabaseClient } from '@supabase/supabase-js'
import { asRows } from '@/lib/supabase/as-db-patch'

const CLIENT_SELECT = [
  'id',
  'name',
  'cpf',
  'rg',
  'birth_date',
  'email',
  'phone',
  'whatsapp',
  'profession',
  'status',
  'sexo',
  'cep',
  'rua',
  'numero',
  'bairro',
  'address',
  'city',
  'state',
  'notes',
  'observacoes_relevantes',
  'created_at',
  'updated_at',
  'caso_encerrado_em',
].join(', ')

export type PacoteExportacaoCliente = {
  gerado_em: string
  cliente: Record<string, unknown>
  documentos: Array<{
    id: string
    title: string | null
    agent_type: string | null
    status: string | null
    created_at: string | null
  }>
  anexos: Array<{
    id: string
    nome: string | null
    mime: string | null
    path: string
    created_at?: string | null
  }>
}

export async function montarExportacaoCliente(
  db: SupabaseClient,
  clientId: string,
): Promise<{ ok: true; pacote: PacoteExportacaoCliente } | { ok: false; erro: string }> {
  const { data: clienteRaw, error } = await db
    .from('clients')
    .select(CLIENT_SELECT)
    .eq('id', clientId)
    .maybeSingle()

  if (error) return { ok: false, erro: error.message }
  if (!clienteRaw) return { ok: false, erro: 'Cliente não encontrado' }

  const { data: docsRaw } = await db
    .from('documents')
    .select('id, title, agent_type, status, created_at')
    .eq('client_id', clientId)
    .limit(2000)

  const { data: anexosRaw, error: anxErr } = await db
    .from('armazenamento_arquivos')
    .select('id, nome, mime, path, created_at')
    .eq('client_id', clientId)
    .limit(2000)

  const anexos = anxErr
    ? []
    : asRows<
        {
          id: string
          nome: string | null
          mime: string | null
          path: string
          created_at?: string | null
        }[]
      >(anexosRaw || [])

  return {
    ok: true,
    pacote: {
      gerado_em: new Date().toISOString(),
      cliente: asRows<Record<string, unknown>>(clienteRaw),
      documentos: asRows<
        {
          id: string
          title: string | null
          agent_type: string | null
          status: string | null
          created_at: string | null
        }[]
      >(docsRaw || []),
      anexos,
    },
  }
}
