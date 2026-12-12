/**
 * Download de modelo pronto (.docx) com logo no cabeçalho + abertura no editor.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { montarLogoCabecalho } from '@/lib/documento-logo-server'
import { injetarLogoCabecalhoDocx } from '@/lib/modelos-pessoais/docx-injetar-logo'
import { docxParaHtml } from '@/lib/editor/docx-io'
import { baixarBytesModelo, obterModeloPronto } from '@/lib/conteudo/modelos-prontos'
import type { Database } from '@/lib/supabase/database.types'

type Client = SupabaseClient<Database>

export async function montarDocxModeloComLogo(opts: {
  supabase: Client
  userId: string
  officeId?: string | null
  modeloId: string
  incluirLogo?: boolean
  logoAlign?: 'left' | 'center'
}): Promise<{ buffer: Buffer; filename: string; titulo: string } | null> {
  const modelo = await obterModeloPronto(opts.supabase, opts.modeloId)
  if (!modelo?.arquivo_path) return null

  const raw = await baixarBytesModelo(opts.supabase, modelo)
  if (!raw) return null

  const logo = await montarLogoCabecalho({
    supabase: opts.supabase,
    userId: opts.userId,
    officeId: opts.officeId,
    body: {
      incluir_logo: opts.incluirLogo !== false,
      logo_align: opts.logoAlign || 'left',
    },
  })

  const buffer = await injetarLogoCabecalhoDocx(raw, {
    logoDataUrl: logo.logo_data_url,
    align: logo.logo_align,
    incluirLogo: logo.incluir_logo,
  })

  const base =
    (modelo.arquivo_nome || `${modelo.titulo}.docx`).replace(/[^\w.\-À-ÿ ]+/g, '_') ||
    'modelo.docx'
  const filename = base.toLowerCase().endsWith('.docx') ? base : `${base}.docx`

  return { buffer, filename, titulo: modelo.titulo }
}

/**
 * Cria um documento no editor a partir do modelo pronto (HTML via mammoth).
 */
export async function abrirModeloNoEditor(opts: {
  supabase: Client
  userId: string
  officeId?: string | null
  modeloId: string
}): Promise<{ documentId: string } | null> {
  const montado = await montarDocxModeloComLogo({
    supabase: opts.supabase,
    userId: opts.userId,
    officeId: opts.officeId,
    modeloId: opts.modeloId,
  })
  if (!montado) return null

  const u8 = new Uint8Array(montado.buffer)
  const ab = u8.buffer.slice(
    u8.byteOffset,
    u8.byteOffset + u8.byteLength,
  ) as ArrayBuffer
  const { html } = await docxParaHtml(ab)

  const { data, error } = await opts.supabase
    .from('documents')
    .insert({
      lawyer_id: opts.userId,
      office_id: opts.officeId || null,
      title: montado.titulo,
      content: html,
      status: 'draft',
      agent_type: 'modelo_pronto',
    })
    .select('id')
    .single()

  if (error || !data?.id) {
    throw new Error(error?.message || 'Falha ao criar documento no editor')
  }

  return { documentId: String(data.id) }
}
