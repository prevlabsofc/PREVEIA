import type { MetadataRoute } from 'next'
import { ROBOTS_DISALLOW, SITE_ORIGIN } from '@/lib/seo/site'

/**
 * Uma regra só para todos os UAs (inclui ClaudeBot): Allow / nas públicas,
 * Disallow nos paths privados. Não há segunda regra liberando/bloqueando ClaudeBot.
 *
 * Nota operacional: o Cloudflare Managed robots.txt ainda pode injetar
 * `User-agent: ClaudeBot` + `Disallow: /` (e o mesmo para GPTBot etc.).
 * Isso recria o conflito bloqueado+liberado em produção — desligar esses
 * bloqueios em AI Crawl Control / Managed Content (ver docs/seo/checklist-pos-deploy.md).
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [...ROBOTS_DISALLOW],
    },
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
  }
}
