/**
 * Converte a 1ª página de um PDF em PNG (cliente).
 * Usa pdfjs-dist sob demanda; se indisponível, lança erro amigável.
 */

export async function pdfPrimeiraPaginaParaPng(file: File): Promise<File> {
  let getDocument: typeof import('pdfjs-dist').getDocument
  let GlobalWorkerOptions: typeof import('pdfjs-dist').GlobalWorkerOptions
  let version = '4.10.38'
  try {
    const pdfjs = await import('pdfjs-dist')
    getDocument = pdfjs.getDocument
    GlobalWorkerOptions = pdfjs.GlobalWorkerOptions
    version = pdfjs.version || version
  } catch {
    throw new Error('Suporte a PDF indisponível neste navegador. Envie PNG ou JPG.')
  }

  GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${version}/pdf.worker.min.mjs`

  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await getDocument({ data }).promise
  const page = await doc.getPage(1)
  const viewport = page.getViewport({ scale: 2 })

  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(viewport.width))
  canvas.height = Math.max(1, Math.floor(viewport.height))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponível.')

  // pdfjs 4.x: RenderParameters com canvasContext + viewport
  await page.render({ canvasContext: ctx, viewport }).promise

  const blob: Blob | null = await new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png'),
  )
  if (!blob) throw new Error('Falha ao converter o PDF.')
  return new File([blob], 'assinatura-pdf.png', {
    type: 'image/png',
    lastModified: Date.now(),
  })
}
