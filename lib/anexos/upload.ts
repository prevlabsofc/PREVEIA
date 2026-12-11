import type { SupabaseClient } from '@supabase/supabase-js'
import {
  BUCKET_ANEXOS,
  kindDeArquivo,
  mimeEfetivo,
  type AnexoContexto,
  type AnexoMeta,
} from '@/lib/anexos/types'
import { comprimirImagemNoNavegador } from '@/lib/anexos/compress-image'
import { validarArquivo } from '@/lib/anexos/validate'

function sanitizeNome(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w.\-]+/g, '_')
    .slice(0, 120)
}

export function montarPathAnexo(opts: {
  officeId: string
  contexto: AnexoContexto
  refId: string
  fileName: string
}): string {
  const id =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  return `${opts.officeId}/${opts.contexto}/${opts.refId}/${id}-${sanitizeNome(opts.fileName)}`
}

export type UploadProgressCb = (pct: number) => void

/**
 * Valida, comprime (imagem) e envia ao Storage.
 * Progresso aproximado (não há XHR nativo no supabase-js em todos os ambientes).
 */
export async function uploadAnexo(opts: {
  supabase: SupabaseClient
  file: File
  officeId: string
  contexto: AnexoContexto
  refId: string
  onProgress?: UploadProgressCb
}): Promise<AnexoMeta> {
  const v = validarArquivo(opts.file)
  if (!v.ok) throw new Error(v.erro)

  opts.onProgress?.(5)
  let file = opts.file
  if (v.kind === 'image') {
    file = await comprimirImagemNoNavegador(opts.file)
  }
  opts.onProgress?.(25)

  const path = montarPathAnexo({
    officeId: opts.officeId,
    contexto: opts.contexto,
    refId: opts.refId,
    fileName: file.name,
  })
  const mime = mimeEfetivo(file)

  opts.onProgress?.(40)
  const { error } = await opts.supabase.storage.from(BUCKET_ANEXOS).upload(path, file, {
    contentType: mime,
    upsert: false,
  })
  if (error) throw new Error(error.message || 'Falha no upload')
  opts.onProgress?.(85)

  const { data: signed } = await opts.supabase.storage
    .from(BUCKET_ANEXOS)
    .createSignedUrl(path, 60 * 60 * 24)

  opts.onProgress?.(100)

  return {
    id: path.split('/').pop() || path,
    name: file.name,
    mime,
    size: file.size,
    path,
    kind: kindDeArquivo(file),
    url: signed?.signedUrl || null,
  }
}

export async function urlAssinadaAnexo(
  supabase: SupabaseClient,
  path: string,
  expiresIn = 3600,
): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(BUCKET_ANEXOS)
    .createSignedUrl(path, expiresIn)
  if (error) return null
  return data?.signedUrl || null
}
