/**
 * Upload de PDF/DOCX/DOTX como RASCUNHO (nova versão; não apaga anterior).
 * Admin de conteúdo ou dono do modelo próprio.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '@/lib/supabase/database.types'
import { requireAdminConteudo } from '@/lib/auth/admin-conteudo'
import { BUCKET_CONTEUDO_MODELOS } from '@/lib/conteudo/tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function client() {
  const cookieStore = await cookies()
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: () => {},
      },
    },
  )
}

const MIME: Record<string, string> = {
  '.docx':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.dotx':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.template',
  '.pdf': 'application/pdf',
}

export async function POST(req: NextRequest) {
  const supabase = await client()
  const gate = await requireAdminConteudo(supabase)
  if (!gate.ok) return gate.response

  const form = await req.formData()
  const alvoTipo = String(form.get('alvo_tipo') || 'modelo_pronto').trim()
  const alvoId = String(form.get('alvo_id') || '').trim()
  const file = form.get('file')
  const textoExtrato = String(form.get('texto') || '')

  if (!alvoId || !(file instanceof File)) {
    return NextResponse.json(
      { error: 'alvo_id_e_file_obrigatorios' },
      { status: 400 },
    )
  }

  if (!['modelo_pronto', 'institucional', 'modelo_proprio', 'curso'].includes(alvoTipo)) {
    return NextResponse.json({ error: 'alvo_tipo_invalido' }, { status: 400 })
  }

  const nome = file.name || 'arquivo.docx'
  const ext = nome.includes('.') ? `.${nome.split('.').pop()!.toLowerCase()}` : ''
  if (!['.docx', '.dotx', '.pdf'].includes(ext)) {
    return NextResponse.json({ error: 'formato_nao_suportado' }, { status: 400 })
  }

  const { data: ultima } = await supabase
    .from('conteudo_versoes')
    .select('versao')
    .eq('alvo_tipo', alvoTipo)
    .eq('alvo_id', alvoId)
    .order('versao', { ascending: false })
    .limit(1)
    .maybeSingle()

  const proxima = Number(ultima?.versao || 0) + 1
  const path = `${alvoTipo}/${alvoId}/v${proxima}_${Date.now()}_${nome.replace(/[^\w.\-]+/g, '_')}`
  const bytes = Buffer.from(await file.arrayBuffer())

  const bucket =
    alvoTipo === 'institucional' ? 'institucional' : BUCKET_CONTEUDO_MODELOS

  const { error: upErr } = await supabase.storage.from(bucket).upload(path, bytes, {
    contentType: MIME[ext] || 'application/octet-stream',
    upsert: false,
  })

  if (upErr) {
    return NextResponse.json({ error: upErr.message }, { status: 400 })
  }

  const { data: versao, error } = await supabase
    .from('conteudo_versoes')
    .insert({
      alvo_tipo: alvoTipo,
      alvo_id: alvoId,
      versao: proxima,
      arquivo_path: path,
      arquivo_nome: nome,
      arquivo_bytes: bytes.length,
      mime: MIME[ext] || null,
      status: 'rascunho',
      criado_por: gate.userId,
      meta: textoExtrato ? { texto_preview: textoExtrato.slice(0, 5000) } : {},
    } as never)
    .select('*')
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  return NextResponse.json({
    ok: true,
    versao,
    message: 'Upload salvo como rascunho. Rode a revisão antes de publicar.',
  })
}

/** GET: lista versões de um alvo. */
export async function GET(req: NextRequest) {
  const supabase = await client()
  const gate = await requireAdminConteudo(supabase)
  if (!gate.ok) return gate.response

  const url = new URL(req.url)
  const alvoTipo = url.searchParams.get('alvo_tipo') || 'modelo_pronto'
  const alvoId = url.searchParams.get('alvo_id')
  if (!alvoId) {
    return NextResponse.json({ error: 'alvo_id_obrigatorio' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('conteudo_versoes')
    .select('*')
    .eq('alvo_tipo', alvoTipo)
    .eq('alvo_id', alvoId)
    .order('versao', { ascending: false })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  return NextResponse.json({ ok: true, versoes: data || [] })
}
