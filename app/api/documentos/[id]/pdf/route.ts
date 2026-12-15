/**
 * Cache de PDF da petição: GET (baixado se válido) · PUT (grava) · DELETE (invalida).
 * Sem LibreOffice — o cliente gera com o mesmo pipeline html2canvas/jsPDF.
 */

import { NextResponse } from 'next/server'
import { createServerComponentClient } from '@/lib/supabase/server'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { BUCKET_ARMAZENAMENTO } from '@/lib/armazenamento/tipos'
import {
  CHAVE_PDF_CONTENT_HASH,
  CHAVE_PDF_PETICAO_PATH,
  hashConteudoParaPdf,
  limparChavesPdfCache,
  pdfCacheValido,
  storagePathPdfPeticao,
} from '@/lib/documentos/pdf-cache'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

async function docDoUsuario(documentId: string, userId: string) {
  const admin = tryCreateAdminClient()
  if (!admin) return null
  const { data } = await admin
    .from('documents')
    .select('id, lawyer_id, content, form_data')
    .eq('id', documentId)
    .maybeSingle()
  if (!data || data.lawyer_id !== userId) return null
  return data
}

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params
  const supabase = await createServerComponentClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const doc = await docDoUsuario(id, user.id)
  if (!doc) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  const form =
    doc.form_data && typeof doc.form_data === 'object' && !Array.isArray(doc.form_data)
      ? (doc.form_data as Record<string, unknown>)
      : {}
  const texto = String(doc.content || '')
  if (!pdfCacheValido(form, texto)) {
    return NextResponse.json({ error: 'cache_miss' }, { status: 404 })
  }

  const path = String(form[CHAVE_PDF_PETICAO_PATH] || '')
  const admin = tryCreateAdminClient()
  if (!admin) {
    return NextResponse.json({ error: 'admin_indisponivel' }, { status: 503 })
  }

  const { data: blob, error } = await admin.storage
    .from(BUCKET_ARMAZENAMENTO)
    .download(path)
  if (error || !blob) {
    return NextResponse.json({ error: 'cache_miss' }, { status: 404 })
  }

  const buf = Buffer.from(await blob.arrayBuffer())
  return new NextResponse(buf, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="peticao.pdf"`,
      'Cache-Control': 'private, max-age=60',
    },
  })
}

export async function PUT(req: Request, ctx: Ctx) {
  const { id } = await ctx.params
  const supabase = await createServerComponentClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const doc = await docDoUsuario(id, user.id)
  if (!doc) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  const body = await req.arrayBuffer()
  if (!body || body.byteLength < 100) {
    return NextResponse.json({ error: 'pdf_vazio' }, { status: 400 })
  }
  if (body.byteLength > 25 * 1024 * 1024) {
    return NextResponse.json({ error: 'pdf_grande' }, { status: 413 })
  }

  const admin = tryCreateAdminClient()
  if (!admin) {
    return NextResponse.json({ error: 'admin_indisponivel' }, { status: 503 })
  }

  const path = storagePathPdfPeticao(id)
  const { error: upErr } = await admin.storage
    .from(BUCKET_ARMAZENAMENTO)
    .upload(path, Buffer.from(body), {
      contentType: 'application/pdf',
      upsert: true,
    })
  if (upErr) {
    return NextResponse.json({ error: upErr.message }, { status: 500 })
  }

  const formPrev =
    doc.form_data && typeof doc.form_data === 'object' && !Array.isArray(doc.form_data)
      ? (doc.form_data as Record<string, unknown>)
      : {}
  const formNext = {
    ...formPrev,
    [CHAVE_PDF_PETICAO_PATH]: path,
    [CHAVE_PDF_CONTENT_HASH]: hashConteudoParaPdf(String(doc.content || '')),
  }

  await admin
    .from('documents')
    .update({ form_data: formNext as never })
    .eq('id', id)

  return NextResponse.json({ ok: true, path })
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params
  const supabase = await createServerComponentClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const doc = await docDoUsuario(id, user.id)
  if (!doc) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  const admin = tryCreateAdminClient()
  if (!admin) {
    return NextResponse.json({ error: 'admin_indisponivel' }, { status: 503 })
  }

  const formPrev =
    doc.form_data && typeof doc.form_data === 'object' && !Array.isArray(doc.form_data)
      ? (doc.form_data as Record<string, unknown>)
      : {}
  const path = String(formPrev[CHAVE_PDF_PETICAO_PATH] || '').trim()
  if (path) {
    await admin.storage.from(BUCKET_ARMAZENAMENTO).remove([path])
  }

  const formNext = limparChavesPdfCache(formPrev)
  await admin
    .from('documents')
    .update({ form_data: formNext as never })
    .eq('id', id)

  return NextResponse.json({ ok: true })
}
