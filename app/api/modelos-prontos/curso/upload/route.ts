import { NextRequest, NextResponse } from 'next/server'
import { requireSuperAdmin } from '@/lib/auth/super-admin'
import { supabaseConteudoFromCookies } from '@/lib/conteudo/supabase-route'
import { BUCKET_CONTEUDO_CURSO } from '@/lib/conteudo/tipos'
import { asDbPatch } from '@/lib/supabase/as-db-patch'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST multipart:
 * - kind=video + aula_id + file
 * - kind=material + aula_id + file + tipo(imagem|pdf) + titulo?
 */
export async function POST(req: NextRequest) {
  const supabase = await supabaseConteudoFromCookies()
  const gate = await requireSuperAdmin(supabase)
  if (!gate.ok) return gate.response

  const form = await req.formData()
  const kind = String(form.get('kind') || '').trim()
  const aulaId = String(form.get('aula_id') || '').trim()
  const file = form.get('file')

  if (!aulaId || !(file instanceof File)) {
    return NextResponse.json(
      { error: 'aula_id_e_file_obrigatorios' },
      { status: 400 },
    )
  }

  const nome = file.name || 'arquivo'
  const path = `aulas/${aulaId}/${Date.now()}_${nome.replace(/[^\w.\-]+/g, '_')}`
  const bytes = Buffer.from(await file.arrayBuffer())
  const mime = file.type || 'application/octet-stream'

  const { error: upErr } = await supabase.storage
    .from(BUCKET_CONTEUDO_CURSO)
    .upload(path, bytes, { contentType: mime, upsert: true })

  if (upErr) {
    return NextResponse.json({ error: upErr.message }, { status: 400 })
  }

  if (kind === 'video') {
    const { data, error } = await supabase
      .from('conteudo_curso_aulas')
      .update(asDbPatch<'conteudo_curso_aulas'>({ video_path: path }))
      .eq('id', aulaId)
      .select('*')
      .single()
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    return NextResponse.json({ ok: true, path, aula: data })
  }

  if (kind === 'material') {
    const tipoRaw = String(form.get('tipo') || 'outro')
    const tipo =
      tipoRaw === 'imagem' || tipoRaw === 'pdf' ? tipoRaw : 'outro'
    const titulo = String(form.get('titulo') || nome).trim()
    const { data, error } = await supabase
      .from('conteudo_curso_materiais')
      .insert(
        asDbPatch<'conteudo_curso_materiais'>({
          aula_id: aulaId,
          tipo,
          titulo,
          arquivo_path: path,
          arquivo_nome: nome,
          ordem: 0,
        }),
      )
      .select('*')
      .single()
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    return NextResponse.json({ ok: true, path, material: data })
  }

  return NextResponse.json({ error: 'kind_invalido' }, { status: 400 })
}
