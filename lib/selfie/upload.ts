import type { SupabaseClient } from '@supabase/supabase-js'
import { comprimirSelfie } from '@/lib/selfie/comprimir'

export const SELFIES_BUCKET = 'selfies'

/** Preferência de foto de perfil: selfie pessoal > logo legado. */
export function urlFotoPerfil(
  selfieUrl?: string | null,
  logoUrl?: string | null,
): string | null {
  const s = String(selfieUrl || '').trim()
  if (s) return s
  const l = String(logoUrl || '').trim()
  return l || null
}

/**
 * Upload da selfie no bucket `selfies` (pasta = auth.uid / lawyerId).
 * Retorna URL pública com cache-buster.
 */
export async function uploadSelfieStorage(
  supabase: SupabaseClient,
  lawyerId: string,
  file: File,
): Promise<{ url: string } | { error: string }> {
  if (!lawyerId) return { error: 'Perfil não identificado.' }
  if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
    return { error: 'Envie uma imagem (JPG, PNG ou WEBP).' }
  }

  const comprimido = await comprimirSelfie(file, { nome: 'selfie' })
  const path = `${lawyerId}/selfie.jpg`

  const { error } = await supabase.storage.from(SELFIES_BUCKET).upload(path, comprimido, {
    upsert: true,
    contentType: 'image/jpeg',
    cacheControl: '3600',
  })

  if (error) return { error: error.message }

  const { data: pub } = supabase.storage.from(SELFIES_BUCKET).getPublicUrl(path)
  const url = `${pub.publicUrl}?t=${Date.now()}`
  return { url }
}

/** Atualiza `lawyers.selfie_url` e faz o upload. */
export async function salvarSelfieAdvogado(
  supabase: SupabaseClient,
  lawyerId: string,
  file: File,
): Promise<{ url: string } | { error: string }> {
  const up = await uploadSelfieStorage(supabase, lawyerId, file)
  if ('error' in up) return up

  const { error } = await supabase
    .from('lawyers')
    .update({ selfie_url: up.url })
    .eq('id', lawyerId)

  if (error) return { error: error.message }
  return up
}

export async function removerSelfieAdvogado(
  supabase: SupabaseClient,
  lawyerId: string,
  selfieUrl?: string | null,
): Promise<{ error?: string }> {
  const path = `${lawyerId}/selfie.jpg`
  await supabase.storage.from(SELFIES_BUCKET).remove([path])

  // Tenta remover extensão antiga se a URL não for .jpg
  const raw = String(selfieUrl || '')
  const m = raw.match(/\/selfies\/([^?]+)/)
  if (m?.[1] && m[1] !== path) {
    await supabase.storage.from(SELFIES_BUCKET).remove([decodeURIComponent(m[1])])
  }

  const { error } = await supabase
    .from('lawyers')
    .update({ selfie_url: null })
    .eq('id', lawyerId)

  if (error) return { error: error.message }
  return {}
}
