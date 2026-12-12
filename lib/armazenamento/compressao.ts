import { COMPRESSAO_IMG } from '@/lib/armazenamento/tipos'

/**
 * Comprime imagem no navegador antes do upload.
 * Alvo: ~4 MB → ~400 KB, máx. ~2000 px no lado maior, JPEG/WebP ~0,8.
 * HEIC/HEIF e tipos não decodificáveis pelo canvas são devolvidos sem alteração.
 */
export async function comprimirImagemNoNavegador(
  file: File,
  maxPx = COMPRESSAO_IMG.maxPx,
  qualidade = COMPRESSAO_IMG.qualidade,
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

  if (escala >= 0.99 && file.size < COMPRESSAO_IMG.skipSeMenorQueBytes) {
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

  const prefereWebp = /\.webp$/i.test(file.name) || file.type === 'image/webp'
  const outType = prefereWebp
    ? 'image/webp'
    : file.type === 'image/png'
      ? 'image/png'
      : 'image/jpeg'

  const blob: Blob | null = await new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b), outType, qualidade),
  )
  if (!blob) return file
  // Se a compressão aumentou o arquivo, mantém o original.
  if (blob.size >= file.size) return file

  const base = file.name.replace(/\.[^.]+$/, '')
  const ext =
    outType === 'image/png' ? 'png' : outType === 'image/webp' ? 'webp' : 'jpg'
  return new File([blob], `${base}.${ext}`, {
    type: outType,
    lastModified: Date.now(),
  })
}

/**
 * PDF escaneado: no navegador não há otimizador robusto sem libs pesadas.
 * Devolve o arquivo; a validação de tamanho/páginas fica no servidor.
 * (Otimização real de PDF fica para pipeline servidor / Agent A.)
 */
export async function otimizarPdfSePossivel(file: File): Promise<File> {
  return file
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
