import { FAQ_PUBLICA, type FaqItem } from '@/lib/seo/faq'
import {
  SITE_EMAIL_SUPORTE,
  SITE_LOGO_URL,
  SITE_NAME,
  SITE_ORIGIN,
  absoluteUrl,
} from '@/lib/seo/site'

export type JsonLdRecord = Record<string, unknown>

export function organizationSchema(): JsonLdRecord {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    alternateName: ['Marple IA', 'Marple IA Jurídica'],
    url: SITE_ORIGIN,
    logo: SITE_LOGO_URL,
    email: SITE_EMAIL_SUPORTE,
    // TODO-INTEGRACAO: LinkedIn/Instagram oficiais do Marple — sameAs só quando os perfis existirem no repo.
    parentOrganization: {
      '@type': 'Organization',
      name: 'Prev Labs',
    },
  }
}

export function websiteSchema(): JsonLdRecord {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: SITE_ORIGIN,
    inLanguage: 'pt-BR',
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: SITE_ORIGIN,
    },
  }
}

export function softwareApplicationSchema(): JsonLdRecord {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: SITE_NAME,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    inLanguage: 'pt-BR',
    url: SITE_ORIGIN,
    description:
      'Software de IA para advogados previdenciários: rascunho de petições, organização de clientes e processos e modelos de documentos para revisão do advogado.',
    audience: {
      '@type': 'Audience',
      audienceType: 'Advogados',
    },
    // TODO-INTEGRACAO: incluir offers (Autônomo, Pequeno, Médio, Enterprise) quando os preços estiverem públicos na landing.
  }
}

export function webPageSchema(input: {
  path: string
  name: string
  description: string
}): JsonLdRecord {
  const url = absoluteUrl(input.path)
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: input.name,
    description: input.description,
    url,
    inLanguage: 'pt-BR',
    isPartOf: {
      '@type': 'WebSite',
      name: SITE_NAME,
      url: SITE_ORIGIN,
    },
  }
}

export function faqPageSchema(items: readonly FaqItem[] = FAQ_PUBLICA): JsonLdRecord {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  }
}

export function breadcrumbSchema(
  crumbs: { name: string; path: string }[],
): JsonLdRecord {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  }
}

/** Remove chaves undefined para o JSON-LD ficar válido. */
export function compactJsonLd(value: JsonLdRecord): JsonLdRecord {
  const out: JsonLdRecord = {}
  for (const [key, entry] of Object.entries(value)) {
    if (entry !== undefined) out[key] = entry
  }
  return out
}
