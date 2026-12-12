import { NextRequest, NextResponse } from 'next/server'
import { requireSuperAdmin } from '@/lib/auth/super-admin'
import { supabaseConteudoFromCookies } from '@/lib/conteudo/supabase-route'
import { BUCKET_CONTEUDO_MODELOS } from '@/lib/conteudo/tipos'
import { asDbPatch } from '@/lib/supabase/as-db-patch'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** POST multipart: modelo_id + file (.docx) — super admin. */
export async function POST(req: NextRequest) {
  const supabase = await supabaseConteudoFromCookies()
  const gate = await requireSuperAdmin(supabase)
  if (!gate.ok) return gate.response

  const form = await req.formData()
  const modeloId = String(form.get('modelo_id') || '').trim()
  const file = form.get('file')
  if (!modeloId || !(file instanceof File)) {
    return NextResponse.json(
      { error: 'modelo_id_e_file_obrigatorios' },
      { status: 400 },
    )
  }

  const nome = file.name || 'modelo.docx'
  if (!/\.docx$/i.test(nome)) {
    return NextResponse.json({ error: 'apenas_docx' }, { status: 400 })
  }

  const path = `${modeloId}/${Date.now()}_${nome.replace(/[^\w.\-]+/g, '_')}`
  const bytes = Buffer.from(await file.arrayBuffer())

  const { error: upErr } = await supabase.storage
    .from(BUCKET_CONTEUDO_MODELOS)
    .upload(path, bytes, {
      contentType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      upsert: true,
    })

  if (upErr) {
    return NextResponse.json({ error: upErr.message }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('conteudo_modelos_prontos')
    .update(
      asDbPatch<'conteudo_modelos_prontos'>({
        arquivo_path: path,
        arquivo_nome: nome,
        arquivo_bytes: bytes.length,
      }),
    )
    .eq('id', modeloId)
    .select('*')
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  return NextResponse.json({ ok: true, path, modelo: data })
}
