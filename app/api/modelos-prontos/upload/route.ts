import { NextRequest, NextResponse } from 'next/server'
import { requireAdminConteudo } from '@/lib/auth/admin-conteudo'
import { supabaseConteudoFromCookies } from '@/lib/conteudo/supabase-route'
import { BUCKET_CONTEUDO_MODELOS } from '@/lib/conteudo/tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST multipart: modelo_id + file (.docx|.dotx|.pdf)
 * Salva como RASCUNHO em conteudo_versoes (não sobrescreve a publicada).
 * Publique após revisão em /api/revisao-conteudo.
 */
export async function POST(req: NextRequest) {
  const supabase = await supabaseConteudoFromCookies()
  const gate = await requireAdminConteudo(supabase)
  if (!gate.ok) return gate.response

  const form = await req.formData()
  const modeloId = String(form.get('modelo_id') || '').trim()
  const file = form.get('file')
  const texto = String(form.get('texto') || '')
  if (!modeloId || !(file instanceof File)) {
    return NextResponse.json(
      { error: 'modelo_id_e_file_obrigatorios' },
      { status: 400 },
    )
  }

  const nome = file.name || 'modelo.docx'
  if (!/\.(docx|dotx|pdf)$/i.test(nome)) {
    return NextResponse.json({ error: 'formato_nao_suportado' }, { status: 400 })
  }

  // Delega ao endpoint de versões (histórico + rascunho)
  const fd = new FormData()
  fd.set('alvo_tipo', 'modelo_pronto')
  fd.set('alvo_id', modeloId)
  fd.set('file', file)
  if (texto) fd.set('texto', texto)

  const { data: ultima } = await supabase
    .from('conteudo_versoes')
    .select('versao')
    .eq('alvo_tipo', 'modelo_pronto')
    .eq('alvo_id', modeloId)
    .order('versao', { ascending: false })
    .limit(1)
    .maybeSingle()

  const proxima = Number(ultima?.versao || 0) + 1
  const path = `modelo_pronto/${modeloId}/v${proxima}_${Date.now()}_${nome.replace(/[^\w.\-]+/g, '_')}`
  const bytes = Buffer.from(await file.arrayBuffer())
  const ext = nome.split('.').pop()?.toLowerCase() || 'docx'
  const mime =
    ext === 'pdf'
      ? 'application/pdf'
      : ext === 'dotx'
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.template'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

  const { error: upErr } = await supabase.storage
    .from(BUCKET_CONTEUDO_MODELOS)
    .upload(path, bytes, { contentType: mime, upsert: false })

  if (upErr) {
    return NextResponse.json({ error: upErr.message }, { status: 400 })
  }

  const { data: versao, error } = await supabase
    .from('conteudo_versoes')
    .insert({
      alvo_tipo: 'modelo_pronto',
      alvo_id: modeloId,
      versao: proxima,
      arquivo_path: path,
      arquivo_nome: nome,
      arquivo_bytes: bytes.length,
      mime,
      status: 'rascunho',
      criado_por: gate.userId,
      meta: texto ? { texto_preview: texto.slice(0, 5000) } : {},
    } as never)
    .select('*')
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  return NextResponse.json({
    ok: true,
    path,
    versao,
    message: 'Salvo como rascunho. Rode a revisão antes de publicar.',
  })
}
