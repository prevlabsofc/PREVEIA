/**
 * Persiste edição aceita: aplica ops no .docx original (se houver) e
 * atualiza o texto em documents.content. A prévia NÃO é a fonte do binário.
 */

import 'server-only'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { carregarMembrosEscritorio } from '@/lib/equipe'
import {
  aplicarOpEmParagrafos,
  paragrafosParaTexto,
  textoParaParagrafos,
  type ParagrafoOp,
} from '@/lib/editor/paragrafo-ops'
import { aplicarOpsNoDocx } from '@/lib/editor/docx-paragrafo-ops'
import { baixarArquivoModelo } from '@/lib/modelos-pessoais/repositorio'

export async function handleAplicarEdicaoDocumento(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const documentId = String(body.documentId || '').trim()
    const ops = Array.isArray(body.ops) ? (body.ops as ParagrafoOp[]) : []
    const textoFinalCliente = body.textoFinal
      ? String(body.textoFinal)
      : null
    const docxBase64 = body.docxBase64 ? String(body.docxBase64) : null
    const modeloArquivoPath = body.modeloArquivoPath
      ? String(body.modeloArquivoPath)
      : null

    if (!ops.length && !textoFinalCliente) {
      return Response.json(
        { error: 'Nenhuma operação aceita' },
        { status: 400 },
      )
    }

    const userId = contexto.sessao.user.id
    const officeId = contexto.acesso.officeId
    const supabase = contexto.sessao.supabase
    const membros = await carregarMembrosEscritorio(
      supabase,
      userId,
      officeId ? [officeId] : null,
    )
    const ids = membros.map((m) => m.id)
    if (!ids.includes(userId)) ids.push(userId)

    let contentAtual = textoFinalCliente || ''
    let title: string | null = null

    if (documentId && !documentId.startsWith('local-')) {
      const { data, error } = await supabase
        .from('documents')
        .select('id, content, title, lawyer_id')
        .eq('id', documentId)
        .in('lawyer_id', ids)
        .maybeSingle()

      if (error) {
        return Response.json({ error: error.message }, { status: 400 })
      }
      if (!data) {
        return Response.json(
          { error: 'Documento não encontrado' },
          { status: 404 },
        )
      }
      title = (data as { title?: string | null }).title || null
      if (!contentAtual) {
        contentAtual = String(
          (data as { content?: string | null }).content || '',
        )
      }
    }

    if (!textoFinalCliente && ops.length && contentAtual) {
      let pars = textoParaParagrafos(contentAtual)
      for (const op of ops) {
        pars = aplicarOpEmParagrafos(pars, op).paragrafos
      }
      contentAtual = paragrafosParaTexto(pars)
    }

    const avisos: string[] = []
    let docxBuffer: Buffer | null = null

    if (docxBase64) {
      try {
        docxBuffer = Buffer.from(docxBase64, 'base64')
      } catch {
        avisos.push('docxBase64 inválido — texto salvo sem binário')
      }
    } else if (modeloArquivoPath) {
      const baixado = await baixarArquivoModelo(supabase, modeloArquivoPath)
      if (baixado.buffer) docxBuffer = baixado.buffer
      else if (baixado.error) {
        avisos.push(`Não foi possível baixar o .docx: ${baixado.error}`)
      }
    }

    let docxAplicadoBase64: string | null = null
    if (docxBuffer && ops.length) {
      const res = aplicarOpsNoDocx(docxBuffer, ops)
      avisos.push(...res.avisos)
      docxAplicadoBase64 = res.buffer.toString('base64')
    } else if (!docxBuffer) {
      avisos.push(
        'Sem .docx original — salvamos só o texto. Para fidelidade de formatação, envie o arquivo .docx.',
      )
    }

    if (documentId && !documentId.startsWith('local-')) {
      const { error: upErr } = await supabase
        .from('documents')
        .update({ content: contentAtual })
        .eq('id', documentId)
        .in('lawyer_id', ids)

      if (upErr) {
        return Response.json({ error: upErr.message }, { status: 400 })
      }

      try {
        await (
          supabase as unknown as {
            from: (t: string) => {
              insert: (row: Record<string, unknown>) => PromiseLike<{
                error: { message: string } | null
              }>
            }
          }
        )
          .from('documento_versoes')
          .insert({
            document_id: documentId,
            lawyer_id: userId,
            office_id: officeId,
            conteudo: contentAtual,
            origem: 'chat',
            rotulo: 'Edição aceita pelo chat',
          })
      } catch {
        /* migration F pode não estar aplicada */
      }
    }

    return Response.json({
      ok: true,
      title,
      content: contentAtual,
      docxBase64: docxAplicadoBase64,
      avisos,
    })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro ao aplicar edição'
    return Response.json({ error: msg }, { status: 500 })
  }
}
