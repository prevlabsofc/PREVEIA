/**
 * Upload + clonagem de modelo pessoal (DOCX preferencial / PDF com aviso).
 * Não salva até o advogado aprovar o lado a lado — retorna preview + variáveis.
 * Se `salvarRascunho=1`, grava status=rascunho no banco + storage.
 */

import { randomUUID } from 'crypto'
import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { AVISO_PDF_FIDELIDADE } from '@/lib/modelos-pessoais/client'
import { clonarModeloArquivo } from '@/lib/modelos-pessoais/clonar'
import { uploadArquivoModelo } from '@/lib/modelos-pessoais/repositorio'
import type { VariavelModeloPessoal } from '@/lib/modelos-pessoais/tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const ip = req.headers.get('x-forwarded-for') || 'unknown'
    if (!rateLimit(`mp-clonar:${ip}`, 20, 60000)) {
      return Response.json({ error: 'Muitas requisições. Tente novamente em 1 minuto.' }, { status: 429 })
    }

    const { sessao, acesso } = contexto
    const { supabase, user } = sessao

    const ct = req.headers.get('content-type') || ''
    if (!ct.includes('multipart/form-data')) {
      return Response.json({ error: 'Envie multipart/form-data com o arquivo.' }, { status: 400 })
    }

    const form = await req.formData()
    const file = form.get('file')
    if (!(file instanceof File)) {
      return Response.json({ error: 'Arquivo obrigatório (DOCX ou PDF).' }, { status: 400 })
    }

    const nomeArquivo = String(form.get('nomeArquivo') || file.name || 'modelo.docx')
    const nomeModelo = String(form.get('nome') || nomeArquivo.replace(/\.(docx|pdf)$/i, '')).trim()
    const salvarRascunho = String(form.get('salvarRascunho') || '') === '1'
    const varsRaw = form.get('variaveis')
    let variaveisConfirmadas: VariavelModeloPessoal[] | null = null
    if (typeof varsRaw === 'string' && varsRaw.trim()) {
      try {
        const parsed = JSON.parse(varsRaw)
        if (Array.isArray(parsed)) variaveisConfirmadas = parsed
      } catch {
        /* ignore */
      }
    }

    const lower = nomeArquivo.toLowerCase()
    const isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf'
    const isDocx =
      lower.endsWith('.docx') ||
      file.type.includes('wordprocessingml') ||
      file.type.includes('officedocument')

    if (!isPdf && !isDocx) {
      return Response.json(
        { error: 'Formato não suportado. Envie Word (.docx) ou PDF.' },
        { status: 400 },
      )
    }

    if (file.size > 15 * 1024 * 1024) {
      return Response.json({ error: 'Arquivo maior que 15 MB.' }, { status: 400 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const resultado = await clonarModeloArquivo({
      buffer,
      nomeArquivo,
      mime: file.type,
      variaveisConfirmadas,
    })

    const payload: Record<string, unknown> = {
      previewOriginal: resultado.previewOriginal,
      previewClone: resultado.previewClone,
      variaveis: resultado.variaveis,
      avisoPdf: resultado.avisoPdf,
      aviso: resultado.avisoPdf ? AVISO_PDF_FIDELIDADE : null,
      nomeArquivo,
      mime: file.type || (isPdf ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
      nome: nomeModelo,
    }

    if (!salvarRascunho) {
      // Template em base64 só para o passo de aprovação (sem persistir ainda)
      payload.templateBase64 = resultado.templateBuffer
        ? resultado.templateBuffer.toString('base64')
        : null
      payload.originalBase64 = buffer.toString('base64')
      return Response.json(payload)
    }

    const modeloId = randomUUID()
    const basePath = `${user.id}/${modeloId}`
    const originalPath = `${basePath}/original${isPdf ? '.pdf' : '.docx'}`
    const templatePath = `${basePath}/v1-template.docx`

    const upOrig = await uploadArquivoModelo(
      supabase,
      originalPath,
      buffer,
      file.type || 'application/octet-stream',
    )
    if (upOrig.error) {
      return Response.json({ error: `Storage original: ${upOrig.error}` }, { status: 500 })
    }

    if (resultado.templateBuffer) {
      const upTpl = await uploadArquivoModelo(
        supabase,
        templatePath,
        resultado.templateBuffer,
        resultado.mimeTemplate,
      )
      if (upTpl.error) {
        return Response.json({ error: `Storage template: ${upTpl.error}` }, { status: 500 })
      }
    }

    const row = {
      id: modeloId,
      lawyer_id: user.id,
      autor_id: user.id,
      office_id: acesso.officeId,
      nome: nomeModelo,
      titulo: nomeModelo,
      tipo: 'peticao',
      conteudo: resultado.previewClone || '',
      compartilhado: false,
      visibilidade: 'privado' as const,
      arquivo_original_path: originalPath,
      arquivo_original_nome: nomeArquivo,
      arquivo_mime: file.type || null,
      arquivo_template_path: resultado.templateBuffer ? templatePath : null,
      preview_original: resultado.previewOriginal,
      preview_clone: resultado.previewClone,
      variaveis: resultado.variaveis,
      versao: 1,
      status: 'rascunho',
      aviso_pdf: resultado.avisoPdf,
    }

    const { data, error } = await supabase.from('modelos_pessoais').insert(row).select('*').single()
    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }

    return Response.json({
      ...payload,
      modelo: data,
      id: modeloId,
    })
  } catch (e: unknown) {
    console.error('[modelos-pessoais/clonar]', e)
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro ao clonar modelo' },
      { status: 500 },
    )
  }
}
