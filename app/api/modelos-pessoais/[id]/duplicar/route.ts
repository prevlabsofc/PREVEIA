/**
 * Duplica um modelo pessoal (metadados + cópia dos arquivos no storage).
 */

import { randomUUID } from 'crypto'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  baixarArquivoModelo,
  normalizeModeloPessoal,
  obterModeloPessoal,
  uploadArquivoModelo,
} from '@/lib/modelos-pessoais/repositorio'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const { id } = await ctx.params
    const { sessao, acesso } = contexto
    const { supabase, user } = sessao

    const { data: origem, error } = await obterModeloPessoal(supabase, id)
    if (error || !origem) {
      return Response.json({ error: error || 'Modelo não encontrado' }, { status: 404 })
    }

    const novoId = randomUUID()
    const base = `${user.id}/${novoId}`
    let originalPath: string | null = null
    let templatePath: string | null = null

    if (origem.arquivo_original_path) {
      const { buffer } = await baixarArquivoModelo(supabase, origem.arquivo_original_path)
      if (buffer) {
        const ext = origem.arquivo_original_nome?.match(/\.[a-z0-9]+$/i)?.[0] || '.docx'
        originalPath = `${base}/original${ext}`
        await uploadArquivoModelo(
          supabase,
          originalPath,
          buffer,
          origem.arquivo_mime || 'application/octet-stream',
        )
      }
    }
    if (origem.arquivo_template_path) {
      const { buffer } = await baixarArquivoModelo(supabase, origem.arquivo_template_path)
      if (buffer) {
        templatePath = `${base}/v1-template.docx`
        await uploadArquivoModelo(
          supabase,
          templatePath,
          buffer,
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        )
      }
    }

    const nome = `${origem.nome} (cópia)`
    const row: Record<string, unknown> = {
      id: novoId,
      lawyer_id: user.id,
      autor_id: user.id,
      office_id: acesso.officeId,
      nome,
      titulo: nome,
      tipo: origem.tipo || 'peticao',
      conteudo: origem.conteudo || origem.preview_clone || '',
      compartilhado: false,
      visibilidade: 'privado',
      arquivo_original_path: originalPath,
      arquivo_original_nome: origem.arquivo_original_nome,
      arquivo_mime: origem.arquivo_mime,
      arquivo_template_path: templatePath,
      preview_original: origem.preview_original,
      preview_clone: origem.preview_clone,
      variaveis: origem.variaveis,
      versao: 1,
      status: origem.status === 'aprovado' ? 'aprovado' : 'rascunho',
      aviso_pdf: origem.aviso_pdf,
      origem_arquivo: origem.origem_arquivo || (origem.aviso_pdf ? 'pdf' : 'docx'),
      revisao_visual_confirmada: Boolean(origem.revisao_visual_confirmada),
      pdf_escaneado: Boolean(origem.pdf_escaneado),
      usos_count: 0,
    }

    let { data, error: insErr } = await supabase
      .from('modelos_pessoais')
      .insert(row)
      .select('*')
      .single()

    if (insErr) {
      const {
        origem_arquivo: _o,
        revisao_visual_confirmada: _r,
        pdf_escaneado: _p,
        usos_count: _u,
        ...legacy
      } = row
      const fb = await supabase.from('modelos_pessoais').insert(legacy).select('*').single()
      if (fb.error) return Response.json({ error: fb.error.message }, { status: 500 })
      data = fb.data
    }

    return Response.json({
      modelo: normalizeModeloPessoal(data as Record<string, unknown>, acesso.nome),
    })
  } catch (e: unknown) {
    console.error('[modelos-pessoais/duplicar]', e)
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro ao duplicar' },
      { status: 500 },
    )
  }
}
