/**
 * GET  — lista modelos pessoais (próprios + liberados ao escritório)
 * POST — salva/aprova modelo após revisão lado a lado (body JSON com base64 ou id rascunho)
 */

import { randomUUID } from 'crypto'
import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { clonarModeloArquivo } from '@/lib/modelos-pessoais/clonar'
import {
  listarModelosPessoais,
  normalizeModeloPessoal,
  salvarVersaoModelo,
  uploadArquivoModelo,
} from '@/lib/modelos-pessoais/repositorio'
import {
  atualizarItensRevisao,
  vincularRevisaoAoModelo,
} from '@/lib/modelos-pessoais/revisao-repositorio'
import type { VariavelModeloPessoal, VisibilidadeModeloPessoal } from '@/lib/modelos-pessoais/tipos'
import type { StatusItemRevisaoModelo } from '@/lib/modelos-pessoais/revisao-tipos'
import { aprenderComModeloPessoal } from '@/lib/ia/memoria'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { data, error } = await listarModelosPessoais(contexto.sessao.supabase, {
    lawyerId: contexto.sessao.user.id,
    officeId: contexto.acesso.officeId,
    incluirEscritorio: true,
  })
  if (error) return Response.json({ error }, { status: 500 })
  return Response.json({ modelos: data })
}

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const ip = req.headers.get('x-forwarded-for') || 'unknown'
    if (!rateLimit(`mp-save:${ip}`, 30, 60000)) {
      return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
    }

    const { sessao, acesso } = contexto
    const { supabase, user } = sessao
    const body = (await req.json()) as {
      id?: string
      nome?: string
      visibilidade?: VisibilidadeModeloPessoal
      variaveis?: VariavelModeloPessoal[]
      originalBase64?: string
      templateBase64?: string
      nomeArquivo?: string
      mime?: string
      previewOriginal?: string
      previewClone?: string
      avisoPdf?: boolean
      aprovar?: boolean
      reclonar?: boolean
      /** Sessão de revisão pré-salvar a vincular após o insert. */
      revisaoId?: string | null
      /** Decisões do advogado na revisão (auditoria). */
      revisaoDecisoes?: Array<{ id: string; status: StatusItemRevisaoModelo }>
    }

    const visibilidade: VisibilidadeModeloPessoal = body.visibilidade === 'escritorio' ? 'escritorio' : 'privado'
    if (visibilidade === 'escritorio' && !acesso.officeId) {
      return Response.json(
        { error: 'Sem escritório vinculado — não é possível liberar para o escritório.' },
        { status: 400 },
      )
    }

    // Atualiza rascunho existente
    if (body.id) {
      const { data: atual, error: errGet } = await supabase
        .from('modelos_pessoais')
        .select('*')
        .eq('id', body.id)
        .maybeSingle()
      if (errGet || !atual) {
        return Response.json({ error: errGet?.message || 'Modelo não encontrado' }, { status: 404 })
      }
      const autor = String(atual.autor_id || atual.lawyer_id)
      if (autor !== user.id) {
        return Response.json({ error: 'Só o autor pode editar este modelo.' }, { status: 403 })
      }

      let previewClone = body.previewClone ?? atual.preview_clone
      let previewOriginal = body.previewOriginal ?? atual.preview_original
      let variaveis = body.variaveis ?? atual.variaveis
      let templatePath = atual.arquivo_template_path as string | null
      let versao = Number(atual.versao || 1)
      let avisoPdf = body.avisoPdf ?? Boolean(atual.aviso_pdf)

      if (body.reclonar && body.variaveis?.length && atual.arquivo_original_path) {
        const { data: blob, error: dlErr } = await supabase.storage
          .from('modelos-pessoais')
          .download(atual.arquivo_original_path)
        if (dlErr || !blob) {
          return Response.json({ error: dlErr?.message || 'Falha ao baixar original' }, { status: 500 })
        }
        const buf = Buffer.from(await blob.arrayBuffer())
        const resultado = await clonarModeloArquivo({
          buffer: buf,
          nomeArquivo: String(atual.arquivo_original_nome || 'modelo.docx'),
          mime: atual.arquivo_mime,
          variaveisConfirmadas: body.variaveis,
        })
        previewClone = resultado.previewClone
        previewOriginal = resultado.previewOriginal
        variaveis = resultado.variaveis
        avisoPdf = resultado.avisoPdf
        versao = versao + 1
        if (resultado.templateBuffer) {
          templatePath = `${user.id}/${body.id}/v${versao}-template.docx`
          const up = await uploadArquivoModelo(
            supabase,
            templatePath,
            resultado.templateBuffer,
            resultado.mimeTemplate,
          )
          if (up.error) return Response.json({ error: up.error }, { status: 500 })
        }
      }

      const patch = {
        nome: body.nome?.trim() || atual.nome || atual.titulo,
        titulo: body.nome?.trim() || atual.titulo || atual.nome,
        visibilidade,
        compartilhado: visibilidade === 'escritorio',
        office_id: acesso.officeId,
        variaveis,
        preview_original: previewOriginal,
        preview_clone: previewClone,
        arquivo_template_path: templatePath,
        conteudo: previewClone || atual.conteudo || '',
        versao,
        aviso_pdf: avisoPdf,
        status: body.aprovar ? 'aprovado' : atual.status || 'rascunho',
        updated_at: new Date().toISOString(),
      }

      const { data, error } = await supabase
        .from('modelos_pessoais')
        .update(patch)
        .eq('id', body.id)
        .select('*')
        .single()
      if (error) return Response.json({ error: error.message }, { status: 500 })

      const modelo = normalizeModeloPessoal(data as Record<string, unknown>, acesso.nome)
      if (modelo && body.aprovar) {
        await salvarVersaoModelo(supabase, modelo, 'Aprovação / atualização')
        await aprenderComModeloPessoal(supabase, {
          lawyerId: user.id,
          officeId: acesso.officeId,
          modeloId: modelo.id,
          nomeModelo: modelo.nome || modelo.titulo || 'Modelo pessoal',
          tipoPeca: modelo.tipo || modelo.categoria || 'peticao',
          previewTexto: modelo.preview_clone || modelo.conteudo || null,
          usosCount: modelo.usos_count,
        })
      }
      return Response.json({ modelo })
    }

    // Novo a partir de base64 (fluxo aprovação sem rascunho prévio)
    if (!body.originalBase64) {
      return Response.json({ error: 'Informe id do rascunho ou originalBase64.' }, { status: 400 })
    }

    const originalBuf = Buffer.from(body.originalBase64, 'base64')
    const nomeArquivo = body.nomeArquivo || 'modelo.docx'
    const nomeModelo = (body.nome || nomeArquivo.replace(/\.(docx|pdf)$/i, '')).trim()

    let templateBuf: Buffer | null = body.templateBase64
      ? Buffer.from(body.templateBase64, 'base64')
      : null
    let previewOriginal = body.previewOriginal || ''
    let previewClone = body.previewClone || ''
    let variaveis = body.variaveis || []
    let avisoPdf = Boolean(body.avisoPdf)
    let origemArquivo = avisoPdf ? 'pdf' : 'docx'
    let pdfEscaneado = Boolean((body as { pdfEscaneado?: boolean }).pdfEscaneado)

    if (!templateBuf || body.reclonar) {
      const resultado = await clonarModeloArquivo({
        buffer: originalBuf,
        nomeArquivo,
        mime: body.mime,
        variaveisConfirmadas: body.variaveis || null,
      })
      templateBuf = resultado.templateBuffer
      previewOriginal = resultado.previewOriginal
      previewClone = resultado.previewClone
      variaveis = resultado.variaveis
      avisoPdf = resultado.avisoPdf
      origemArquivo = resultado.origemArquivo
      pdfEscaneado = resultado.pdfEscaneado
    }

    const modeloId = randomUUID()
    const basePath = `${user.id}/${modeloId}`
    const isPdf = nomeArquivo.toLowerCase().endsWith('.pdf')
    const originalPath = `${basePath}/original${isPdf ? '.pdf' : '.docx'}`
    const templatePath = `${basePath}/v1-template.docx`

    const upOrig = await uploadArquivoModelo(
      supabase,
      originalPath,
      originalBuf,
      body.mime || 'application/octet-stream',
    )
    if (upOrig.error) return Response.json({ error: upOrig.error }, { status: 500 })

    if (templateBuf) {
      const upTpl = await uploadArquivoModelo(
        supabase,
        templatePath,
        templateBuf,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      )
      if (upTpl.error) return Response.json({ error: upTpl.error }, { status: 500 })
    }

    const row: Record<string, unknown> = {
      id: modeloId,
      lawyer_id: user.id,
      autor_id: user.id,
      office_id: acesso.officeId,
      nome: nomeModelo,
      titulo: nomeModelo,
      tipo: 'peticao',
      conteudo: previewClone,
      compartilhado: visibilidade === 'escritorio',
      visibilidade,
      arquivo_original_path: originalPath,
      arquivo_original_nome: nomeArquivo,
      arquivo_mime: body.mime || null,
      arquivo_template_path: templateBuf ? templatePath : null,
      preview_original: previewOriginal,
      preview_clone: previewClone,
      variaveis,
      versao: 1,
      status: body.aprovar === false ? 'rascunho' : 'aprovado',
      aviso_pdf: avisoPdf,
      origem_arquivo: origemArquivo,
      revisao_visual_confirmada: !avisoPdf,
      pdf_escaneado: pdfEscaneado,
    }

    let { data, error } = await supabase.from('modelos_pessoais').insert(row).select('*').single()
    if (error) {
      const {
        origem_arquivo: _o,
        revisao_visual_confirmada: _r,
        pdf_escaneado: _p,
        ...legacy
      } = row
      const fb = await supabase.from('modelos_pessoais').insert(legacy).select('*').single()
      if (fb.error) return Response.json({ error: fb.error.message }, { status: 500 })
      data = fb.data
      error = null
    }

    const modelo = normalizeModeloPessoal(data as Record<string, unknown>, acesso.nome)
    if (modelo && modelo.status === 'aprovado') {
      await salvarVersaoModelo(supabase, modelo, 'Versão inicial aprovada', 'aprovacao')
      await aprenderComModeloPessoal(supabase, {
        lawyerId: user.id,
        officeId: acesso.officeId,
        modeloId: modelo.id,
        nomeModelo: modelo.nome || modelo.titulo || 'Modelo pessoal',
        tipoPeca: modelo.tipo || modelo.categoria || 'peticao',
        previewTexto: modelo.preview_clone || modelo.conteudo || null,
        usosCount: modelo.usos_count,
      })
    }

    if (modelo && body.revisaoId) {
      await vincularRevisaoAoModelo(supabase, body.revisaoId, modelo.id)
      if (body.revisaoDecisoes?.length) {
        await atualizarItensRevisao(supabase, {
          revisaoId: body.revisaoId,
          lawyerId: user.id,
          decisoes: body.revisaoDecisoes.map((d) => ({
            id: d.id,
            status: d.status,
            versaoAplicada: d.status === 'corrigido' ? modelo.versao : null,
          })),
        })
      }
    }

    return Response.json({ modelo })
  } catch (e: unknown) {
    console.error('[modelos-pessoais POST]', e)
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro ao salvar modelo' },
      { status: 500 },
    )
  }
}
