import { NextRequest, NextResponse } from 'next/server'
import { supabaseConteudoFromCookies } from '@/lib/conteudo/supabase-route'
import {
  baixarBytesImprimir,
  obterModeloPronto,
} from '@/lib/conteudo/modelos-prontos'
import { extrairTextoDocx } from '@/lib/modelos-pessoais/docx-texto'
import { gerarPdfDoTexto } from '@/lib/modelos-pessoais/gerar-pdf'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** GET ?id=&formato=docx|pdf — baixa arquivo de originais/ (em branco). */
export async function GET(req: NextRequest) {
  const supabase = await supabaseConteudoFromCookies()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const id = req.nextUrl.searchParams.get('id') || ''
  const formato = (req.nextUrl.searchParams.get('formato') || 'docx').toLowerCase()
  if (!id) {
    return NextResponse.json({ error: 'id_obrigatorio' }, { status: 400 })
  }

  try {
    const modelo = await obterModeloPronto(supabase, id)
    if (!modelo) {
      return NextResponse.json(
        {
          error:
            'O arquivo deste modelo não foi encontrado. Envie o modelo novamente.',
          code: 'arquivo_nao_encontrado',
        },
        { status: 404 },
      )
    }
    const buf = await baixarBytesImprimir(supabase, modelo)
    if (!buf) {
      return NextResponse.json(
        {
          error:
            'O arquivo deste modelo não foi encontrado. Envie o modelo novamente.',
          code: 'arquivo_nao_encontrado',
        },
        { status: 404 },
      )
    }

    const baseNome =
      (modelo.arquivo_imprimir_nome ||
        modelo.arquivo_nome ||
        `${modelo.titulo}.docx`).replace(/[^\w.\-À-ÿ ]+/g, '_') || 'modelo.docx'

    if (formato === 'pdf') {
      const texto = extrairTextoDocx(buf)
      const pdf = gerarPdfDoTexto({
        titulo: modelo.titulo,
        texto: texto || '(Documento em branco)',
      })
      const nomePdf = baseNome.replace(/\.docx$/i, '') + '.pdf'
      return new NextResponse(new Uint8Array(pdf), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${encodeURIComponent(nomePdf)}"`,
          'Cache-Control': 'no-store',
        },
      })
    }

    const nome = baseNome.toLowerCase().endsWith('.docx')
      ? baseNome
      : `${baseNome}.docx`
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(nome)}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro'
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
