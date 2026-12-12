/**
 * Resolução server-side da logo para cabeçalho de documentos.
 * Equipe → offices.logo_url; autônomo/fallback → lawyers.logo_url.
 * Prefs: logo_align + incluir_logo (body ou adv).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  LOGO_MAX_H_PX,
  normalizarLogoAlign,
  type LogoAlign,
} from '@/lib/documento-logo-prefs'
import type { DadosAdvogadoPeticao } from '@/lib/peticao-export'
import type { Database } from '@/lib/supabase/database.types'

export type LogoCabecalhoOpts = {
  logo_url: string | null
  logo_align: LogoAlign
  incluir_logo: boolean
  /** Data-URL pronta para embutir (quando fetch ok). */
  logo_data_url: string | null
}

export function lerPrefsLogoDoBody(
  body: Record<string, unknown>,
  adv?: DadosAdvogadoPeticao | null,
): { logo_align: LogoAlign; incluir_logo: boolean } {
  const rawAlign =
    body.logo_align ??
    body.logoAlign ??
    adv?.logo_align ??
    null
  const rawIncluir =
    body.incluir_logo ??
    body.incluirLogo ??
    adv?.incluir_logo
  return {
    logo_align: normalizarLogoAlign(rawAlign),
    incluir_logo: rawIncluir === false || rawIncluir === 'false' ? false : true,
  }
}

export async function logoUrlParaDataUrl(
  url: string | null | undefined,
): Promise<string | null> {
  const src = String(url || '').trim()
  if (!src) return null
  if (src.startsWith('data:image/') && src.length > 64) return src
  if (!/^https?:\/\//i.test(src)) return null
  try {
    const res = await fetch(src, {
      headers: { Accept: 'image/*,*/*' },
      cache: 'no-store',
    })
    if (!res.ok) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length < 32 || buf.length > 4 * 1024 * 1024) return null
    let ct = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
    if (!ct.startsWith('image/')) {
      if (buf[0] === 0x89 && buf[1] === 0x50) ct = 'image/png'
      else if (buf[0] === 0xff && buf[1] === 0xd8) ct = 'image/jpeg'
      else if (buf[0] === 0x47 && buf[1] === 0x49) ct = 'image/gif'
      else if (buf[0] === 0x52 && buf[1] === 0x49) ct = 'image/webp'
      else ct = 'image/png'
    }
    return `data:${ct};base64,${buf.toString('base64')}`
  } catch {
    return null
  }
}

/** Resolve URL da logo: office (se houver) → lawyer. */
export async function resolverLogoUrlUsuario(
  supabase: SupabaseClient<Database>,
  userId: string,
  officeId?: string | null,
): Promise<string | null> {
  let officeLogo: string | null = null
  if (officeId) {
    const { data: of } = await supabase
      .from('offices')
      .select('logo_url, parent_office_id')
      .eq('id', officeId)
      .maybeSingle()
    officeLogo = (of?.logo_url as string | null) || null
    if (!officeLogo && of?.parent_office_id) {
      const { data: matriz } = await supabase
        .from('offices')
        .select('logo_url')
        .eq('id', of.parent_office_id)
        .maybeSingle()
      officeLogo = (matriz?.logo_url as string | null) || null
    }
  }
  if (officeLogo) return officeLogo

  const { data: lawyer } = await supabase
    .from('lawyers')
    .select('logo_url, office_id')
    .eq('id', userId)
    .maybeSingle()
  const lawyerLogo = (lawyer?.logo_url as string | null) || null
  if (lawyerLogo) return lawyerLogo

  const oid = officeId || (lawyer?.office_id as string | null) || null
  if (oid && !officeId) {
    const { data: of } = await supabase
      .from('offices')
      .select('logo_url')
      .eq('id', oid)
      .maybeSingle()
    return (of?.logo_url as string | null) || null
  }
  return null
}

export async function montarLogoCabecalho(opts: {
  supabase: SupabaseClient<Database>
  userId: string
  officeId?: string | null
  body?: Record<string, unknown>
  adv?: DadosAdvogadoPeticao | null
}): Promise<LogoCabecalhoOpts> {
  const prefs = lerPrefsLogoDoBody(opts.body || {}, opts.adv)
  if (!prefs.incluir_logo) {
    return {
      logo_url: null,
      logo_align: prefs.logo_align,
      incluir_logo: false,
      logo_data_url: null,
    }
  }

  const fromAdv = opts.adv?.logo_url ? String(opts.adv.logo_url).trim() : ''
  const logoUrl =
    fromAdv ||
    (await resolverLogoUrlUsuario(opts.supabase, opts.userId, opts.officeId))

  const dataUrl = await logoUrlParaDataUrl(logoUrl)
  return {
    logo_url: dataUrl || logoUrl,
    logo_align: prefs.logo_align,
    incluir_logo: true,
    logo_data_url: dataUrl,
  }
}

export function aplicarLogoNoAdv(
  adv: DadosAdvogadoPeticao,
  logo: LogoCabecalhoOpts,
): DadosAdvogadoPeticao {
  if (!logo.incluir_logo) {
    return {
      ...adv,
      logo_url: null,
      banner_url: null,
      incluir_logo: false,
      logo_align: logo.logo_align,
    }
  }
  return {
    ...adv,
    logo_url: logo.logo_data_url || logo.logo_url || adv.logo_url || null,
    incluir_logo: true,
    logo_align: logo.logo_align,
  }
}

export { LOGO_MAX_H_PX }
