/**
 * POST — dispara (ou re-dispara) revisão pós-geração de um documento.
 * Não consome cota.
 */

import Anthropic from '@anthropic-ai/sdk'
import { after } from 'next/server'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  dispararRevisaoEmBackground,
  executarRevisaoDocumento,
  marcarDocumentoEmRevisao,
} from '@/lib/ia/revisao'
import { ehContratoDocumento, ehProcuracaoDocumento } from '@/lib/contrato-honorarios'

export const maxDuration = 120

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }

    const body = (await req.json().catch(() => ({}))) as {
      documentId?: string
      sync?: boolean
    }
    const documentId = String(body.documentId || '').trim()
    if (!documentId) {
      return Response.json({ error: 'documentId obrigatório' }, { status: 400 })
    }

    const { data: doc, error } = await contexto.sessao.supabase
      .from('documents')
      .select('id, content, form_data, agent_type, client_name, lawyer_id, office_id')
      .eq('id', documentId)
      .maybeSingle()

    if (error || !doc) {
      return Response.json({ error: 'Documento não encontrado' }, { status: 404 })
    }

    const agentType = String(doc.agent_type || '')
    if (ehContratoDocumento(agentType) || ehProcuracaoDocumento(agentType)) {
      return Response.json(
        { error: 'Revisão IA aplica-se apenas a petições' },
        { status: 400 },
      )
    }

    const texto = String(doc.content || '').trim()
    if (!texto) {
      return Response.json({ error: 'Documento sem conteúdo' }, { status: 400 })
    }

    const formData =
      doc.form_data && typeof doc.form_data === 'object' && !Array.isArray(doc.form_data)
        ? (doc.form_data as Record<string, unknown>)
        : {}

    await marcarDocumentoEmRevisao(documentId)

    const opts = {
      documentId,
      texto,
      formData,
      agentType,
      clientName: doc.client_name ? String(doc.client_name) : null,
      userId: contexto.sessao.user.id,
      officeId: doc.office_id ? String(doc.office_id) : null,
      anthropic: new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || '' }),
    }

    if (body.sync) {
      const resultado = await executarRevisaoDocumento(opts)
      return Response.json({
        ok: true,
        status: resultado?.status ?? 'erro',
        pontos: resultado?.pontos ?? [],
        timing: resultado?.timing ?? null,
      })
    }

    try {
      after(() => {
        dispararRevisaoEmBackground(opts)
      })
    } catch {
      dispararRevisaoEmBackground(opts)
    }

    return Response.json({ ok: true, status: 'em_revisao' })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Erro na revisão'
    return Response.json({ error: msg }, { status: 500 })
  }
}
