import { NextRequest, NextResponse } from 'next/server'
import { supabaseConteudoFromCookies } from '@/lib/conteudo/supabase-route'
import {
  BUCKET_MODELOS_BASE,
  CATEGORIAS_MODELO_PRONTO,
} from '@/lib/conteudo/tipos'
import { garantirDocx } from '@/lib/modelos/dotx-para-docx'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST multipart: file + titulo? + categoria? + visibilidade? (privado|escritorio)
 * Salva modelo próprio (só imprimir/editar, sem campos).
 */
export async function POST(req: NextRequest) {
  const supabase = await supabaseConteudoFromCookies()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { data: me } = await supabase
    .from('lawyers')
    .select('office_id, is_super_admin')
    .eq('id', user.id)
    .maybeSingle()

  const officeId = me?.office_id
  if (!officeId) {
    return NextResponse.json(
      { error: 'escritorio_obrigatorio' },
      { status: 400 },
    )
  }

  const form = await req.formData()
  const file = form.get('file')
  const tituloForm = String(form.get('titulo') || '').trim()
  const categoriaRaw = String(form.get('categoria') || 'outro').trim().toLowerCase()
  const visibilidadeRaw = String(form.get('visibilidade') || 'escritorio')
    .trim()
    .toLowerCase()
  const visibilidade =
    visibilidadeRaw === 'privado' ? 'privado' : 'escritorio'

  const categoria = (
    CATEGORIAS_MODELO_PRONTO as readonly string[]
  ).includes(categoriaRaw)
    ? categoriaRaw
    : 'outro'

  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'arquivo_obrigatorio' }, { status: 400 })
  }

  const nomeOrig = file.name || 'modelo.docx'
  const isPdf = /\.pdf$/i.test(nomeOrig)
  const isWord = /\.(docx|dotx)$/i.test(nomeOrig)
  if (!isPdf && !isWord) {
    return NextResponse.json(
      { error: 'apenas_docx_dotx_ou_pdf' },
      { status: 400 },
    )
  }

  const ab = await file.arrayBuffer()
  let storagePath: string
  let nome: string
  let buffer: Buffer
  let contentType: string

  if (isPdf) {
    buffer = Buffer.from(ab)
    nome = nomeOrig.replace(/[^\w.\-]+/g, '_')
    const slugBase = nome
      .replace(/\.pdf$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40)
    const slug = `proprio-${officeId.slice(0, 8)}-${slugBase || 'modelo'}-${Date.now().toString(36)}`
    storagePath = `proprio/${officeId}/${slug}.pdf`
    contentType = 'application/pdf'
  } else {
    const converted = garantirDocx(Buffer.from(ab), nomeOrig)
    buffer = converted.buffer
    nome = converted.nome
    const slugBase = nome
      .replace(/\.docx$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40)
    const slug = `proprio-${officeId.slice(0, 8)}-${slugBase || 'modelo'}-${Date.now().toString(36)}`
    storagePath = `proprio/${officeId}/${slug}.docx`
    contentType =
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  }

  const { error: upErr } = await supabase.storage
    .from(BUCKET_MODELOS_BASE)
    .upload(storagePath, buffer, {
      contentType,
      upsert: true,
    })
  if (upErr) {
    return NextResponse.json({ error: upErr.message }, { status: 400 })
  }

  const titulo =
    tituloForm ||
    nomeOrig.replace(/\.(docx|dotx|pdf)$/i, '') ||
    'Meu modelo'

  const slugRow = storagePath
    .split('/')
    .pop()
    ?.replace(/\.(docx|pdf)$/i, '') || `proprio-${Date.now()}`

  const { data, error } = await supabase
    .from('conteudo_modelos_prontos')
    .insert({
      slug: slugRow,
      familia: 'proprio',
      chave_modelo: null,
      titulo,
      categoria,
      beneficio: '',
      descricao: isPdf
        ? 'Modelo próprio (PDF). Disponível para download / visualização.'
        : 'Modelo próprio do escritório. Para preencher automaticamente, marque os campos {{…}} — veja o guia de campos.',
      publicado: true,
      vis_publico: false,
      vis_liberado: false,
      vis_pessoas: true,
      planos_liberados: [],
      office_id: officeId,
      modo_preenchimento: 'so_imprimir',
      arquivo_imprimir_path: storagePath,
      arquivo_imprimir_nome: nome,
      arquivo_imprimir_bytes: buffer.length,
      arquivo_template_path: isPdf ? null : storagePath,
      arquivo_template_nome: isPdf ? null : nome,
      arquivo_template_bytes: isPdf ? null : buffer.length,
      arquivo_path: storagePath,
      arquivo_nome: nome,
      arquivo_bytes: buffer.length,
      created_by: user.id,
      ordem: 500,
      meta: {
        familia: 'proprio',
        aviso_sem_campos: true,
        visibilidade,
        formato: isPdf ? 'pdf' : 'docx',
      },
    })
    .select('id')
    .single()

  if (error || !data?.id) {
    return NextResponse.json(
      { error: error?.message || 'falha_ao_salvar' },
      { status: 400 },
    )
  }

  if (visibilidade === 'privado') {
    await supabase.from('conteudo_acessos').insert({
      recurso_tipo: 'modelo',
      recurso_id: data.id,
      office_id: null,
      lawyer_id: user.id,
    })
  } else {
    await supabase.from('conteudo_acessos').insert({
      recurso_tipo: 'modelo',
      recurso_id: data.id,
      office_id: officeId,
      lawyer_id: null,
    })
  }

  return NextResponse.json({
    id: data.id,
    aviso: isPdf
      ? 'PDF enviado. Disponível em Docs rápidos conforme a categoria.'
      : 'Para preencher automaticamente, marque os campos {{…}} no documento. Consulte o guia de campos.',
    guiaUrl: '/modelos-prontos#guia-campos',
  })
}
