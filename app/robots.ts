import type { MetadataRoute } from 'next'
import { ROBOTS_DISALLOW, SEARCH_AND_AI_USER_AGENTS, SITE_ORIGIN } from '@/lib/seo/site'

const sharedRule = {
  allow: '/',
  disallow: [...ROBOTS_DISALLOW],
}

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        ...sharedRule,
      },
      {
        userAgent: [...SEARCH_AND_AI_USER_AGENTS],
        ...sharedRule,
      },
    ],
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
  }
}
