/**
 * GET /api/lgpd/acessos — log de acesso a documentos sensíveis (dono).
 * POST /api/lgpd/acessos — registra abertura de documento sensível.
 */

import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { asRows } from '@/lib/supabase/as-db-patch'
import { registrarAcessoDocumentoSensivel } from '@/lib/lgpd/acesso'
import type { AcaoAcessoDoc, CategoriaDocSensivel } from '@/lib/lgpd/constantes'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const url = new URL(req.url)
  const limit = Math.min(
    200,
    Math.max(1, Number(url.searchParams.get('limit') || 50)),
  )

  const { data: offices } = await sessao.supabase
    .from('offices')
    .select('id')
    .eq('owner_id', sessao.user.id)

  const officeIds = asRows<{ id: string }[]>(offices || []).map((o) => o.id)
  if (!officeIds.length) {
    return Response.json({ ok: true, isOwner: false, itens: [] })
  }

  const primeira = await sessao.supabase
    .from('lgpd_acesso_documentos_log')
    .select(
      'id, office_id, lawyer_id, client_id, document_id, storage_path, titulo, categoria, acao, created_at',
    )
    .in('office_id', officeIds)
    .order('created_at', { ascending: false })
    .limit(limit)

  let data: unknown = primeira.data
  let error = primeira.error

  if (error && /acao|schema cache|Could not find/i.test(error.message)) {
    const retry = await sessao.supabase
      .from('lgpd_acesso_documentos_log')
      .select(
        'id, office_id, lawyer_id, client_id, document_id, storage_path, titulo, categoria, created_at',
      )
      .in('office_id', officeIds)
      .order('created_at', { ascending: false })
      .limit(limit)
    data = retry.data
    error = retry.error
  }

  if (error) {
    if (/does not exist|schema cache|Could not find/i.test(error.message)) {
      return Response.json({
        ok: true,
        isOwner: true,
        itens: [],
        migrationPendente: true,
      })
    }
    return Response.json({ error: error.message }, { status: 500 })
  }

  // Nomes dos advogados (melhor esforço)
  const lawyerIds = [
    ...new Set(
      asRows<{ lawyer_id: string }[]>(data || []).map((r) => r.lawyer_id),
    ),
  ]
  const nomes: Record<string, string> = {}
  if (lawyerIds.length) {
    const { data: lawyers } = await sessao.supabase
      .from('lawyers')
      .select('id, name')
      .in('id', lawyerIds)
    for (const l of asRows<{ id: string; name: string | null }[]>(
      lawyers || [],
    )) {
      nomes[l.id] = l.name || l.id
    }
  }

  const itens = asRows<
    {
      id: string
      office_id: string | null
      lawyer_id: string
      client_id: string | null
      document_id: string | null
      storage_path: string | null
      titulo: string | null
      categoria: string
      acao?: string | null
      created_at: string
    }[]
  >(data || []).map((r) => ({
    ...r,
    lawyer_nome: nomes[r.lawyer_id] || null,
  }))

  return Response.json({ ok: true, isOwner: true, itens })
}

export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => ({}))) as {
    officeId?: string | null
    clientId?: string | null
    documentId?: string | null
    storagePath?: string | null
    titulo?: string | null
    agentType?: string | null
    nomeArquivo?: string | null
    categoria?: CategoriaDocSensivel | null
    acao?: AcaoAcessoDoc | null
  }

  // Resolve office_id do advogado se não veio
  let officeId = body.officeId ?? null
  if (!officeId) {
    const { data: me } = await sessao.supabase
      .from('lawyers')
      .select('office_id')
      .eq('id', sessao.user.id)
      .maybeSingle()
    officeId =
      me && typeof (me as { office_id?: string | null }).office_id === 'string'
        ? (me as { office_id: string }).office_id
        : null
  }

  const result = await registrarAcessoDocumentoSensivel(sessao.supabase, {
    lawyerId: sessao.user.id,
    officeId,
    clientId: body.clientId ?? null,
    documentId: body.documentId ?? null,
    storagePath: body.storagePath ?? null,
    titulo: body.titulo ?? null,
    agentType: body.agentType ?? null,
    nomeArquivo: body.nomeArquivo ?? null,
    categoria: body.categoria ?? null,
    acao: body.acao === 'download' ? 'download' : 'visualizacao',
  })

  return Response.json(result)
}
