import type { SupabaseClient } from '@supabase/supabase-js'
import { processarLogo } from '@/lib/media/image-process'

export const LOGOS_BUCKET = 'logos'

export async function salvarLogoAdvogado(
  supabase: SupabaseClient,
  lawyerId: string,
  file: File,
  opts?: {
    transparente?: boolean
    /** Autônomo: espelha a mesma URL em offices.logo_url. */
    mirrorOfficeId?: string | null
  },
): Promise<{ url: string } | { error: string }> {
  try {
    const processado = await processarLogo(file, { transparente: opts?.transparente })
    const ext =
      processado.type === 'image/svg+xml'
        ? 'svg'
        : processado.type === 'image/png'
          ? 'png'
          : processado.type === 'image/webp'
            ? 'webp'
            : 'jpg'
    const path = `${lawyerId}/lawyer-logo.${ext}`
    const { error } = await supabase.storage.from(LOGOS_BUCKET).upload(path, processado, {
      upsert: true,
      contentType: processado.type || `image/${ext}`,
      cacheControl: '3600',
    })
    if (error) return { error: error.message }
    const { data: pub } = supabase.storage.from(LOGOS_BUCKET).getPublicUrl(path)
    const url = `${pub.publicUrl}?t=${Date.now()}`
    const { error: dbErr } = await supabase
      .from('lawyers')
      .update({ logo_url: url })
      .eq('id', lawyerId)
    if (dbErr) return { error: dbErr.message }
    const officeId = String(opts?.mirrorOfficeId || '').trim()
    if (officeId) {
      await supabase.from('offices').update({ logo_url: url }).eq('id', officeId)
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('marple:escritorio-refresh'))
      }
    }
    return { url }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Falha ao enviar a logo.' }
  }
}

export async function removerLogoAdvogado(
  supabase: SupabaseClient,
  lawyerId: string,
  opts?: { mirrorOfficeId?: string | null },
): Promise<{ error?: string }> {
  const { error } = await supabase.from('lawyers').update({ logo_url: null }).eq('id', lawyerId)
  if (error) return { error: error.message }
  const officeId = String(opts?.mirrorOfficeId || '').trim()
  if (officeId) {
    await supabase.from('offices').update({ logo_url: null }).eq('id', officeId)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('marple:escritorio-refresh'))
    }
  }
  return {}
}

export async function salvarLogoEscritorio(
  supabase: SupabaseClient,
  officeId: string,
  file: File,
  opts?: { transparente?: boolean; persist?: boolean },
): Promise<{ url: string } | { error: string }> {
  try {
    const processado = await processarLogo(file, { transparente: opts?.transparente })
    const ext =
      processado.type === 'image/svg+xml'
        ? 'svg'
        : processado.type === 'image/png'
          ? 'png'
          : processado.type === 'image/webp'
            ? 'webp'
            : 'jpg'
    const path = `offices/${officeId}/logo.${ext}`
    const { error } = await supabase.storage.from(LOGOS_BUCKET).upload(path, processado, {
      upsert: true,
      contentType: processado.type || `image/${ext}`,
      cacheControl: '3600',
    })
    if (error) return { error: error.message }
    const { data: pub } = supabase.storage.from(LOGOS_BUCKET).getPublicUrl(path)
    const url = `${pub.publicUrl}?t=${Date.now()}`
    if (opts?.persist !== false) {
      const { error: dbErr } = await supabase
        .from('offices')
        .update({ logo_url: url })
        .eq('id', officeId)
      if (dbErr) return { error: dbErr.message }
    }
    return { url }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Falha ao enviar a logo.' }
  }
}
