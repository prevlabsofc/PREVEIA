import type { Metadata } from 'next'
import { absoluteUrl, type PublicRouteDef } from '@/lib/seo/site'
import { SEO_PAGINA_CONTRATOS_PUBLICADA } from '@/lib/seo/flags'

export function metadataFromRoute(
  route: PublicRouteDef,
  options?: { noindex?: boolean },
): Metadata {
  const noindex = options?.noindex ?? Boolean(route.requiresContratosFlag && !SEO_PAGINA_CONTRATOS_PUBLICADA)
  const url = absoluteUrl(route.path)
  return {
    title: { absolute: route.titleAbsolute },
    description: route.description,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      locale: 'pt_BR',
      siteName: 'Marple',
      url,
      title: route.titleAbsolute,
      description: route.description,
    },
    twitter: {
      card: 'summary_large_image',
      title: route.titleAbsolute,
      description: route.description,
    },
    robots: noindex
      ? { index: false, follow: false, googleBot: { index: false, follow: false } }
      : { index: true, follow: true },
  }
}
