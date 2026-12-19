import type { SupabaseClient } from '@supabase/supabase-js'
import { processarLogo } from '@/lib/media/image-process'
import { salvarEscritorioRpc } from '@/lib/salvar-escritorio'
import { reportarErro, tratarErroSupabase } from '@/lib/erros'

export const LOGOS_BUCKET = 'logos'

function extensaoDeLogo(type: string): 'svg' | 'png' | 'webp' | 'jpg' {
  if (type === 'image/svg+xml') return 'svg'
  if (type === 'image/png') return 'png'
  if (type === 'image/webp') return 'webp'
  return 'jpg'
}

/** Extrai o path no bucket a partir de uma URL pública/assinada de logos. */
export function pathLogoDeUrl(url: string | null | undefined): string | null {
  const raw = String(url || '').trim()
  if (!raw) return null
  try {
    const u = new URL(raw)
    const marker = `/object/public/${LOGOS_BUCKET}/`
    const markerAuth = `/object/authenticated/${LOGOS_BUCKET}/`
    const markerSign = `/object/sign/${LOGOS_BUCKET}/`
    const pathPart =
      u.pathname.includes(marker)
        ? u.pathname.split(marker)[1]
        : u.pathname.includes(markerAuth)
          ? u.pathname.split(markerAuth)[1]
          : u.pathname.includes(markerSign)
            ? u.pathname.split(markerSign)[1]
            : null
    if (!pathPart) return null
    return decodeURIComponent(pathPart.split('?')[0] || '').replace(/^\/+/, '') || null
  } catch {
    return null
  }
}

export function mensagemErroLogo(erro: string | null | undefined): string {
  const raw = String(erro || '').trim()
  if (!raw) return 'Não foi possível enviar a logo.'
  if (/row-level security|rls|permission|not allowed|unauthorized|403/i.test(raw)) {
    return 'Não foi possível enviar a logo: você não tem permissão para alterar a logo deste escritório.'
  }
  if (/new row violates/i.test(raw)) {
    return 'Não foi possível enviar a logo: permissão insuficiente no armazenamento.'
  }
  return `Não foi possível enviar a logo: ${raw}`
}

async function apagarLogoAnterior(
  supabase: SupabaseClient,
  previousUrl: string | null | undefined,
  keepPath: string,
): Promise<void> {
  const oldPath = pathLogoDeUrl(previousUrl)
  if (!oldPath || oldPath === keepPath) return
  await supabase.storage.from(LOGOS_BUCKET).remove([oldPath])
}

export async function salvarLogoAdvogado(
  supabase: SupabaseClient,
  lawyerId: string,
  file: File,
  opts?: {
    transparente?: boolean
    /** Autônomo: espelha a mesma URL em offices.logo_url. */
    mirrorOfficeId?: string | null
    previousUrl?: string | null
  },
): Promise<{ url: string } | { error: string }> {
  try {
    const processado = await processarLogo(file, { transparente: opts?.transparente })
    const ext = extensaoDeLogo(processado.type)
    const path = `${lawyerId}/lawyer-logo-${Date.now()}.${ext}`
    const { error } = await supabase.storage.from(LOGOS_BUCKET).upload(path, processado, {
      upsert: false,
      contentType: processado.type || `image/${ext}`,
      cacheControl: '3600',
    })
    if (error) {
      tratarErroSupabase(error)
      return { error: mensagemErroLogo(error.message) }
    }
    const { data: pub } = supabase.storage.from(LOGOS_BUCKET).getPublicUrl(path)
    const url = `${pub.publicUrl}?t=${Date.now()}`
    const { error: dbErr } = await supabase
      .from('lawyers')
      .update({ logo_url: url })
      .eq('id', lawyerId)
    if (dbErr) {
      tratarErroSupabase(dbErr)
      return { error: mensagemErroLogo(dbErr.message) }
    }
    const officeId = String(opts?.mirrorOfficeId || '').trim()
    if (officeId) {
      const { error: officeErr } = await salvarEscritorioRpc(supabase, { logo_url: url })
      if (officeErr) {
        reportarErro(officeErr)
        return { error: mensagemErroLogo(officeErr) }
      }
    }
    void apagarLogoAnterior(supabase, opts?.previousUrl, path)
    return { url }
  } catch (e) {
    reportarErro(e)
    return {
      error: mensagemErroLogo(e instanceof Error ? e.message : 'Falha ao enviar a logo.'),
    }
  }
}

export async function removerLogoAdvogado(
  supabase: SupabaseClient,
  lawyerId: string,
  opts?: { mirrorOfficeId?: string | null },
): Promise<{ error?: string }> {
  const { error } = await supabase.from('lawyers').update({ logo_url: null }).eq('id', lawyerId)
  if (error) return { error: mensagemErroLogo(error.message) }
  const officeId = String(opts?.mirrorOfficeId || '').trim()
  if (officeId) {
    const { error: officeErr } = await salvarEscritorioRpc(supabase, { logo_url: null })
    if (officeErr) return { error: mensagemErroLogo(officeErr) }
  }
  return {}
}

export async function salvarLogoEscritorio(
  supabase: SupabaseClient,
  officeId: string,
  file: File,
  opts?: {
    transparente?: boolean
    persist?: boolean
    previousUrl?: string | null
  },
): Promise<{ url: string } | { error: string }> {
  try {
    const processado = await processarLogo(file, { transparente: opts?.transparente })
    const ext = extensaoDeLogo(processado.type)
    // Nome único + upsert:false evita SELECT em storage.objects (logos_select removida).
    const path = `offices/${officeId}/logo-${Date.now()}.${ext}`
    const { error } = await supabase.storage.from(LOGOS_BUCKET).upload(path, processado, {
      upsert: false,
      contentType: processado.type || `image/${ext}`,
      cacheControl: '3600',
    })
    if (error) {
      tratarErroSupabase(error)
      return { error: mensagemErroLogo(error.message) }
    }
    const { data: pub } = supabase.storage.from(LOGOS_BUCKET).getPublicUrl(path)
    const url = `${pub.publicUrl}?t=${Date.now()}`
    if (opts?.persist !== false) {
      const { error: officeErr } = await salvarEscritorioRpc(supabase, { logo_url: url })
      if (officeErr) {
        reportarErro(officeErr)
        return { error: mensagemErroLogo(officeErr) }
      }
    }
    void apagarLogoAnterior(supabase, opts?.previousUrl, path)
    return { url }
  } catch (e) {
    reportarErro(e)
    return {
      error: mensagemErroLogo(e instanceof Error ? e.message : 'Falha ao enviar a logo.'),
    }
  }
}
