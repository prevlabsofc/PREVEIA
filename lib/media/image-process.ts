/** Processamento de imagens no navegador (compressão, fundo, crop, trim). */

export const LOGO_MAX_BYTES = 5 * 1024 * 1024
export const SELFIE_INPUT_MAX_BYTES = 10 * 1024 * 1024
export const ASSINATURA_INPUT_MAX_BYTES = 5 * 1024 * 1024

export function isImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true
  return /\.(jpe?g|png|webp|gif|svg|heic|heif)$/i.test(file.name)
}

export function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
}

export async function loadImageElement(
  source: File | Blob | string,
): Promise<HTMLImageElement> {
  const objectUrl = typeof source === 'string' ? null : URL.createObjectURL(source)
  const src = objectUrl || (source as string)
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('Não foi possível ler a imagem.'))
      if (typeof source === 'string' && /^https?:/i.test(source)) {
        img.crossOrigin = 'anonymous'
      }
      img.src = src
    })
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  }
}

async function canvasToFile(
  canvas: HTMLCanvasElement,
  opts: { type?: string; quality?: number; nome?: string },
): Promise<File> {
  const type = opts.type || 'image/png'
  const quality = opts.quality ?? 0.9
  const blob: Blob | null = await new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b), type, quality),
  )
  if (!blob) throw new Error('Falha ao exportar a imagem.')
  const base = (opts.nome || 'imagem').replace(/\.[^.]+$/, '')
  const ext = type === 'image/jpeg' ? 'jpg' : type === 'image/webp' ? 'webp' : 'png'
  return new File([blob], `${base}.${ext}`, { type, lastModified: Date.now() })
}

/**
 * Remove pixels quase brancos (fundo de scan/foto) tornando-os transparentes.
 * `threshold` 0–255 — quanto maior, mais agressivo.
 */
export function removerFundoBrancoDoCanvas(
  canvas: HTMLCanvasElement,
  threshold = 245,
): HTMLCanvasElement {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return canvas
  const { width, height } = canvas
  const img = ctx.getImageData(0, 0, width, height)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i]
    const g = d[i + 1]
    const b = d[i + 2]
    if (r >= threshold && g >= threshold && b >= threshold) {
      d[i + 3] = 0
    }
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

/** Corta bordas totalmente transparentes (ou quase). */
export function cortarBordasVazias(
  canvas: HTMLCanvasElement,
  alphaMin = 8,
): HTMLCanvasElement {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return canvas
  const { width, height } = canvas
  const data = ctx.getImageData(0, 0, width, height).data

  let top = height
  let left = width
  let right = 0
  let bottom = 0

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = data[(y * width + x) * 4 + 3]
      if (a > alphaMin) {
        if (x < left) left = x
        if (x > right) right = x
        if (y < top) top = y
        if (y > bottom) bottom = y
      }
    }
  }

  if (right < left || bottom < top) return canvas

  const pad = 2
  left = Math.max(0, left - pad)
  top = Math.max(0, top - pad)
  right = Math.min(width - 1, right + pad)
  bottom = Math.min(height - 1, bottom + pad)

  const w = right - left + 1
  const h = bottom - top + 1
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const octx = out.getContext('2d')
  if (!octx) return canvas
  octx.drawImage(canvas, left, top, w, h, 0, 0, w, h)
  return out
}

export async function fileParaCanvas(
  file: File | Blob,
  maxSide = 2048,
): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap | null = null
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    const img = await loadImageElement(file)
    const maior = Math.max(img.naturalWidth, img.naturalHeight)
    const escala = maior > maxSide ? maxSide / maior : 1
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * escala))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * escala))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas indisponível.')
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas
  }

  const { width, height } = bitmap
  const maior = Math.max(width, height)
  const escala = maior > maxSide ? maxSide / maior : 1
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * escala))
  canvas.height = Math.max(1, Math.round(height * escala))
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    throw new Error('Canvas indisponível.')
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas
}

/** Comprime preservando PNG se houver transparência; senão JPEG/WebP. */
export async function comprimirParaUpload(
  file: File,
  opts?: {
    maxPx?: number
    maxBytes?: number
    preferPng?: boolean
    qualidade?: number
    nome?: string
  },
): Promise<File> {
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    return file
  }

  const maxPx = opts?.maxPx ?? 1600
  const maxBytes = opts?.maxBytes ?? 900_000
  const preferPng = opts?.preferPng ?? false
  const nome = opts?.nome || file.name

  let canvas: HTMLCanvasElement
  try {
    canvas = await fileParaCanvas(file, maxPx)
  } catch {
    return file
  }

  if (preferPng || file.type === 'image/png') {
    const png = await canvasToFile(canvas, { type: 'image/png', nome })
    if (png.size <= maxBytes || !opts?.maxBytes) return png
  }

  const qualidades = [opts?.qualidade ?? 0.86, 0.78, 0.7, 0.6, 0.5]
  let melhor: File | null = null
  for (const q of qualidades) {
    const jpg = await canvasToFile(canvas, { type: 'image/jpeg', quality: q, nome })
    melhor = jpg
    if (jpg.size <= maxBytes) return jpg
  }
  return melhor || file
}

export async function processarLogo(
  file: File,
  opts?: { transparente?: boolean },
): Promise<File> {
  if (file.size > LOGO_MAX_BYTES) {
    throw new Error('Arquivo muito grande (máximo 5 MB).')
  }
  const ok =
    isImageFile(file) &&
    (file.type === 'image/svg+xml' ||
      /\.svg$/i.test(file.name) ||
      /jpe?g|png|webp|gif/i.test(file.type) ||
      /\.(jpe?g|png|webp|gif|svg)$/i.test(file.name))
  if (!ok) {
    throw new Error('Use PNG, JPG, SVG ou WEBP.')
  }

  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    if (opts?.transparente) {
      // SVG: envia como está (transparência nativa)
      return file
    }
    return file
  }

  let canvas = await fileParaCanvas(file, 1600)
  if (opts?.transparente) {
    canvas = removerFundoBrancoDoCanvas(canvas, 248)
    canvas = cortarBordasVazias(canvas)
    return canvasToFile(canvas, { type: 'image/png', nome: 'logo' })
  }
  return comprimirParaUpload(file, {
    maxPx: 1600,
    maxBytes: 800_000,
    preferPng: file.type === 'image/png',
    nome: 'logo',
  })
}

/** Recorte circular centralizado (cover) → JPEG quadrado. */
export async function recorteCircularCentralizado(
  source: File | Blob,
  sizePx = 512,
): Promise<File> {
  const canvas = await fileParaCanvas(source, 2048)
  const side = Math.min(canvas.width, canvas.height)
  const sx = Math.floor((canvas.width - side) / 2)
  const sy = Math.floor((canvas.height - side) / 2)

  const out = document.createElement('canvas')
  out.width = sizePx
  out.height = sizePx
  const ctx = out.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponível.')

  ctx.beginPath()
  ctx.arc(sizePx / 2, sizePx / 2, sizePx / 2, 0, Math.PI * 2)
  ctx.closePath()
  ctx.clip()
  ctx.drawImage(canvas, sx, sy, side, side, 0, 0, sizePx, sizePx)

  return canvasToFile(out, { type: 'image/jpeg', quality: 0.9, nome: 'selfie' })
}

export async function processarAssinaturaImagem(
  file: File | Blob,
  opts?: { nome?: string },
): Promise<{ file: File; dataUrl: string }> {
  let canvas = await fileParaCanvas(file, 2000)
  canvas = removerFundoBrancoDoCanvas(canvas, 242)
  canvas = cortarBordasVazias(canvas)
  const out = await canvasToFile(canvas, {
    type: 'image/png',
    nome: opts?.nome || 'assinatura',
  })
  const dataUrl = canvas.toDataURL('image/png')
  return { file: out, dataUrl }
}

export async function canvasAssinaturaParaFile(
  canvas: HTMLCanvasElement,
): Promise<{ file: File; dataUrl: string }> {
  let c = document.createElement('canvas')
  c.width = canvas.width
  c.height = canvas.height
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponível.')
  ctx.drawImage(canvas, 0, 0)
  c = removerFundoBrancoDoCanvas(c, 250)
  c = cortarBordasVazias(c)
  const file = await canvasToFile(c, { type: 'image/png', nome: 'assinatura' })
  return { file, dataUrl: c.toDataURL('image/png') }
}
