import { ANEXO_IMG_MAX_PX } from '@/lib/anexos/types'

/**
 * Comprime imagem no navegador (máx. ANEXO_IMG_MAX_PX no maior lado).
 * HEIC/HEIF e tipos não decodificáveis pelo canvas são devolvidos sem alteração.
 */
export async function comprimirImagemNoNavegador(
  file: File,
  maxPx = ANEXO_IMG_MAX_PX,
  qualidade = 0.82,
): Promise<File> {
  if (!file.type.startsWith('image/')) return file
  if (/heic|heif/i.test(file.type) || /\.heic$/i.test(file.name)) return file

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return file
  }

  const { width, height } = bitmap
  const maior = Math.max(width, height)
  const escala = maior > maxPx ? maxPx / maior : 1
  const w = Math.max(1, Math.round(width * escala))
  const h = Math.max(1, Math.round(height * escala))

  if (escala >= 0.99 && file.size < 800_000) {
    bitmap.close()
    return file
  }

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    return file
  }
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()

  const outType = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
  const blob: Blob | null = await new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b), outType, qualidade),
  )
  if (!blob) return file

  const base = file.name.replace(/\.[^.]+$/, '')
  const ext = outType === 'image/png' ? 'png' : 'jpg'
  return new File([blob], `${base}.${ext}`, { type: outType, lastModified: Date.now() })
}

export async function previewDataUrl(file: File): Promise<string | null> {
  if (!file.type.startsWith('image/')) return null
  try {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result || null))
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(file)
    })
  } catch {
    return null
  }
}
