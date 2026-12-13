import { NextRequest, NextResponse } from 'next/server'
import { mkdir, writeFile } from 'fs/promises'
import path from 'path'

/** Pasta fixa — evita path dinâmico na raiz (NFT / file tracing). */
const TMP_DIR = path.join(process.cwd(), 'tmp')

/** Só para teste local — salva PDF (ou imagem) gerado no browser. */
export async function POST(req: NextRequest) {
  if (process.env.NODE_ENV === 'production') {
    return new Response('Not found', { status: 404 })
  }
  const buf = Buffer.from(await req.arrayBuffer())
  const ct = req.headers.get('content-type') || ''
  const name =
    ct.includes('image') || req.headers.get('x-filename')?.endsWith('.jpg')
      ? 'tmp-pdf-page1.jpg'
      : 'peticao-dev.pdf'
  const out = path.join(TMP_DIR, name)
  await mkdir(TMP_DIR, { recursive: true })
  await writeFile(out, buf)
  return NextResponse.json({ ok: true, path: out, bytes: buf.length })
}
