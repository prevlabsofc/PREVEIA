
import { createAdminClient } from '@/lib/supabase/admin'
import {
  downloadLiberado,
  MSG_DOWNLOAD_BLOQUEADO_REVISAO,
  MSG_REVISAO_ERRO,
  normalizarRevisaoStatus,
} from '@/lib/documento-revisao'
import {
  hashTokenDocumento,
  tokenDocumentoValido,
} from '@/lib/documento-acesso'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function admin() {
  return createAdminClient()
}

const ERRO = { error: 'link_indisponivel' as const }

/**
 * GET público — recupera documento pelo token (sem login).
 * Usa service role + hash; nunca lista outros documentos.
 * Recusa (409) se revisao_status ≠ revisado.
 */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await ctx.params
    if (!tokenDocumentoValido(token)) {
      return Response.json(ERRO, { status: 404 })
    }

    const hash = hashTokenDocumento(token)
    const { data, error } = await admin()
      .from('documents')
      .select(
        'id, title, content, agent_type, client_name, created_at, access_token_created_at, lawyer_snapshot, status, revisao_status',
      )
      .eq('access_token_hash', hash)
      .maybeSingle()

    if (error) {
      // Soft-fail: coluna revisao_status ainda não aplicada
      if (/revisao_status/i.test(error.message)) {
        const fallback = await admin()
          .from('documents')
          .select(
            'id, title, content, agent_type, client_name, created_at, access_token_created_at, lawyer_snapshot, status',
          )
          .eq('access_token_hash', hash)
          .maybeSingle()
        if (fallback.error || !fallback.data) {
          return Response.json(ERRO, { status: 404 })
        }
        const d = fallback.data
        return Response.json(
          {
            title: d.title || 'Documento',
            content: d.content || '',
            agent_type: d.agent_type,
            client_name: d.client_name,
            created_at: d.created_at,
            access_token_created_at: d.access_token_created_at,
            lawyer_snapshot: d.lawyer_snapshot || null,
            status: d.status,
            revisao_status: 'revisado',
          },
          { headers: { 'Cache-Control': 'no-store' } },
        )
      }
      return Response.json(ERRO, { status: 404 })
    }

    if (!data) {
      return Response.json(ERRO, { status: 404 })
    }

    const revisao = normalizarRevisaoStatus(data.revisao_status)
    if (!downloadLiberado(revisao)) {
      if (revisao === 'erro') {
        return Response.json(
          {
            error: 'revisao_erro',
            message: MSG_REVISAO_ERRO,
            revisao_status: revisao,
            title: data.title || 'Documento',
          },
          { status: 409, headers: { 'Cache-Control': 'no-store' } },
        )
      }
      return Response.json(
        {
          error: 'revisao_pendente',
          message: MSG_DOWNLOAD_BLOQUEADO_REVISAO,
          revisao_status: revisao || 'em_revisao',
          title: data.title || 'Documento',
        },
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      )
    }

    return Response.json(
      {
        title: data.title || 'Documento',
        content: data.content || '',
        agent_type: data.agent_type,
        client_name: data.client_name,
        created_at: data.created_at,
        access_token_created_at: data.access_token_created_at,
        lawyer_snapshot: data.lawyer_snapshot || null,
        status: data.status,
        revisao_status: revisao || 'revisado',
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch {
    return Response.json(ERRO, { status: 404 })
  }
}
