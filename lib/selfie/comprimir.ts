/** Selfie final: quadrado ≤ 512px, JPEG preferencialmente ≤ ~500 KB. */
export const SELFIE_MAX_PX = 512
export const SELFIE_MAX_BYTES = 500 * 1024

/**
 * Comprime um File/Blob de imagem para no máximo `maxPx` no maior lado
 * e tenta caber em `maxBytes` baixando a qualidade JPEG.
 */
export async function comprimirSelfie(
  source: File | Blob,
  opts?: { maxPx?: number; maxBytes?: number; nome?: string },
): Promise<File> {
  const maxPx = opts?.maxPx ?? SELFIE_MAX_PX
  const maxBytes = opts?.maxBytes ?? SELFIE_MAX_BYTES
  const nomeBase = (opts?.nome || (source instanceof File ? source.name : 'selfie')).replace(
    /\.[^.]+$/,
    '',
  )

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(source)
  } catch {
    if (source instanceof File) return source
    return new File([source], `${nomeBase}.jpg`, { type: 'image/jpeg', lastModified: Date.now() })
  }

  const { width, height } = bitmap
  const maior = Math.max(width, height)
  const escala = maior > maxPx ? maxPx / maior : 1
  const w = Math.max(1, Math.round(width * escala))
  const h = Math.max(1, Math.round(height * escala))

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    if (source instanceof File) return source
    return new File([source], `${nomeBase}.jpg`, { type: 'image/jpeg', lastModified: Date.now() })
  }
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()

  const qualidades = [0.88, 0.8, 0.72, 0.64, 0.55, 0.45]
  let melhor: Blob | null = null

  for (const q of qualidades) {
    const blob: Blob | null = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', q),
    )
    if (!blob) continue
    melhor = blob
    if (blob.size <= maxBytes) break
  }

  if (!melhor) {
    if (source instanceof File) return source
    return new File([source], `${nomeBase}.jpg`, { type: 'image/jpeg', lastModified: Date.now() })
  }

  return new File([melhor], `${nomeBase}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  })
}
