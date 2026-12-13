import type { MetadataRoute } from 'next'
import { absoluteUrl, sitemapRoutes } from '@/lib/seo/site'

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date('2026-12-13')
  return sitemapRoutes().map((route) => ({
    url: absoluteUrl(route.path),
    lastModified,
    changeFrequency: route.audience === 'legal' ? 'yearly' : 'monthly',
    priority: route.priority,
  }))
}
