import type { SupabaseClient } from '@supabase/supabase-js'
import { comprimirSelfie } from '@/lib/selfie/comprimir'

export const SELFIES_BUCKET = 'selfies'

/** TTL padrão da URL assinada (7 dias). */
export const SELFIE_SIGNED_TTL_SEC = 60 * 60 * 24 * 7

/** Extrai o path no bucket a partir de URL pública/assinada ou path puro. */
export function pathSelfieNoBucket(raw?: string | null): string | null {
  const v = String(raw || '').trim()
  if (!v) return null
  if (!v.includes('://') && !v.startsWith('/')) return v.split('?')[0] || null
  const m = v.match(/\/selfies\/([^?]+)/)
  if (m?.[1]) return decodeURIComponent(m[1])
  const m2 = v.match(/\/object\/(?:public|sign|authenticated)\/selfies\/([^?]+)/)
  if (m2?.[1]) return decodeURIComponent(m2[1])
  return null
}

/** Preferência de foto de perfil: selfie pessoal > logo legado.
 * Pode retornar path do bucket (PersonAvatar/useSelfieSrc assinam). */
export function urlFotoPerfil(
  selfieUrl?: string | null,
  logoUrl?: string | null,
): string | null {
  const s = String(selfieUrl || '').trim()
  if (s) {
    if (s.startsWith('blob:') || s.startsWith('data:')) return s
    if (s.startsWith('http://') || s.startsWith('https://')) return s
    // Path no bucket privado selfies (ex.: <uuid>/selfie.jpg)
    if (pathSelfieNoBucket(s) || (!s.includes('://') && s.includes('/'))) return s
  }
  const l = String(logoUrl || '').trim()
  return l || null
}

/** Gera URL assinada para exibir selfie (bucket privado). */
export async function urlSelfieAssinada(
  supabase: SupabaseClient,
  selfieUrlOrPath?: string | null,
  expiresIn = SELFIE_SIGNED_TTL_SEC,
): Promise<string | null> {
  const path = pathSelfieNoBucket(selfieUrlOrPath)
  if (!path) {
    const raw = String(selfieUrlOrPath || '').trim()
    return raw.startsWith('http') || raw.startsWith('blob:') ? raw : null
  }
  const { data, error } = await supabase.storage
    .from(SELFIES_BUCKET)
    .createSignedUrl(path, expiresIn)
  if (error || !data?.signedUrl) return null
  return data.signedUrl
}

/** Resolve selfie_url (path ou URL) para URL assinada quando for path do bucket. */
export async function resolverSelfieUrlParaExibicao(
  supabase: SupabaseClient,
  selfieUrlOrPath?: string | null,
  expiresIn = SELFIE_SIGNED_TTL_SEC,
): Promise<string | null> {
  const raw = String(selfieUrlOrPath || '').trim()
  if (!raw) return null
  if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('blob:')) {
    // URL pública antiga do bucket selfies → re-assina
    if (pathSelfieNoBucket(raw)) {
      return (await urlSelfieAssinada(supabase, raw, expiresIn)) || raw
    }
    return raw
  }
  return urlSelfieAssinada(supabase, raw, expiresIn)
}

/**
 * Upload da selfie no bucket `selfies` (pasta = auth.uid / lawyerId).
 * Persiste o path em `lawyers.selfie_url`; retorna URL assinada para preview.
 */
export async function uploadSelfieStorage(
  supabase: SupabaseClient,
  lawyerId: string,
  file: File,
): Promise<{ url: string; path: string } | { error: string }> {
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

  const signed = await urlSelfieAssinada(supabase, path)
  if (!signed) return { error: 'Falha ao gerar URL assinada da selfie.' }
  return { url: signed, path }
}

/** Atualiza `lawyers.selfie_url` (path) e faz o upload. */
export async function salvarSelfieAdvogado(
  supabase: SupabaseClient,
  lawyerId: string,
  file: File,
): Promise<{ url: string; path: string } | { error: string }> {
  const up = await uploadSelfieStorage(supabase, lawyerId, file)
  if ('error' in up) return up

  const { error } = await supabase
    .from('lawyers')
    .update({ selfie_url: up.path })
    .eq('id', lawyerId)

  if (error) return { error: error.message }
  return { url: up.url, path: up.path }
}

export async function removerSelfieAdvogado(
  supabase: SupabaseClient,
  lawyerId: string,
  selfieUrl?: string | null,
): Promise<{ error?: string }> {
  const path = pathSelfieNoBucket(selfieUrl) || `${lawyerId}/selfie.jpg`
  await supabase.storage.from(SELFIES_BUCKET).remove([path])

  const { error } = await supabase
    .from('lawyers')
    .update({ selfie_url: null })
    .eq('id', lawyerId)

  if (error) return { error: error.message }
  return {}
}
