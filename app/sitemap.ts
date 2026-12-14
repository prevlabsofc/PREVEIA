import { existsSync, statSync } from 'node:fs'
import path from 'node:path'
import type { MetadataRoute } from 'next'
import { absoluteUrl, sitemapRoutes } from '@/lib/seo/site'

/** Resolve o page.tsx da rota pública (inclui route groups como `(auth)`). */
function pageFileForRoute(routePath: string): string | null {
  const candidates =
    routePath === '/'
      ? ['app/page.tsx']
      : [`app${routePath}/page.tsx`, `app/(auth)${routePath}/page.tsx`]

  for (const rel of candidates) {
    const abs = path.join(process.cwd(), rel)
    if (existsSync(abs)) return abs
  }
  return null
}

/** lastmod = mtime real do arquivo da página; omite se o arquivo não existir. */
function lastModifiedFor(routePath: string): Date | undefined {
  const file = pageFileForRoute(routePath)
  if (!file) return undefined
  try {
    return statSync(file).mtime
  } catch {
    return undefined
  }
}

export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapRoutes().map((route) => {
    const lastModified = lastModifiedFor(route.path)
    return {
      url: absoluteUrl(route.path),
      ...(lastModified ? { lastModified } : {}),
      changeFrequency: route.audience === 'legal' ? 'yearly' : 'monthly',
      priority: route.priority,
    }
  })
}
