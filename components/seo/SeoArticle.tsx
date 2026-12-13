import Link from 'next/link'
import { JsonLd } from '@/components/seo/JsonLd'
import type { FaqItem } from '@/lib/seo/faq'
import {
  breadcrumbSchema,
  faqPageSchema,
  webPageSchema,
} from '@/lib/seo/schemas'
import { SITE_NAME, publishedPublicRoutes } from '@/lib/seo/site'

export type SeoArticleProps = {
  path: string
  h1: string
  description: string
  honesty?: { href: string; label: string }
  children: React.ReactNode
  faq: readonly FaqItem[]
  relatedHref?: string
  relatedLabel?: string
  relatedIntro?: string
}

const navStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 16,
  padding: '16px 20px',
  borderBottom: '1px solid rgba(255,255,255,0.08)',
}

export function SeoArticle({
  path,
  h1,
  description,
  honesty,
  children,
  faq,
  relatedHref,
  relatedLabel,
  relatedIntro = 'Saiba mais',
}: SeoArticleProps) {
  const links = publishedPublicRoutes().filter(
    (r) => r.path !== path && r.audience !== 'legal' && r.audience !== 'home',
  )

  return (
    <div className="min-h-screen" style={{ background: '#050505', color: '#e5e5e5' }}>
      <JsonLd data={webPageSchema({ path, name: h1, description })} />
      <JsonLd
        data={breadcrumbSchema([
          { name: 'Home', path: '/' },
          { name: h1, path },
        ])}
      />
      {faq.length > 0 ? <JsonLd data={faqPageSchema(faq)} /> : null}

      <header style={navStyle}>
        <Link href="/" className="text-xl" style={{ fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 700 }}>
          <span className="text-white">Mar</span>
          <span style={{ color: '#D4AF37' }}>ple</span>
        </Link>
        <nav className="flex flex-wrap items-center gap-3 text-sm">
          <Link href="/sobre" prefetch={false} style={{ color: '#c4c4c4' }}>
            Sobre
          </Link>
          <Link href="/perguntas-frequentes" prefetch={false} style={{ color: '#c4c4c4' }}>
            FAQ
          </Link>
          <Link href="/registro" prefetch={false} style={{ color: '#D4AF37' }}>
            Criar conta
          </Link>
        </nav>
      </header>

      <article className="max-w-3xl mx-auto px-5 py-10 leading-relaxed">
        <p className="text-xs mb-4" style={{ color: '#9ca3af' }}>
          <Link href="/">Home</Link>
          <span> › </span>
          <span>{h1}</span>
        </p>
        {honesty ? (
          <p
            className="mb-6 rounded-xl px-4 py-3 text-sm"
            style={{
              background: 'rgba(212,175,55,0.1)',
              border: '1px solid rgba(212,175,55,0.35)',
              color: '#F0D060',
            }}
          >
            O Marple é especializado em advocacia previdenciária.{' '}
            <Link href={honesty.href} className="underline underline-offset-2">
              {honesty.label}
            </Link>
          </p>
        ) : null}
        <h1
          className="text-white text-3xl md:text-4xl mb-6"
          style={{ fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 700 }}
        >
          {h1}
        </h1>
        {children}

        {relatedHref && relatedLabel ? (
          <p className="mt-10 text-sm" style={{ color: '#d4d4d4' }}>
            {relatedIntro}:{' '}
            <Link href={relatedHref} style={{ color: '#D4AF37' }}>
              {relatedLabel}
            </Link>
          </p>
        ) : null}

        {faq.length > 0 ? (
          <section className="mt-12">
            <h2 className="text-white text-2xl mb-4" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
              Perguntas frequentes
            </h2>
            {faq.map((item) => (
              <div key={item.id} className="mb-5">
                <h3 className="text-white text-lg mb-2">{item.question}</h3>
                <p className="text-sm" style={{ color: '#c4c4c4' }}>
                  {item.answer}
                </p>
              </div>
            ))}
          </section>
        ) : null}

        <p className="mt-10">
          <Link
            href="/registro"
            prefetch={false}
            className="inline-flex px-5 py-3 rounded-xl font-semibold"
            style={{ background: 'linear-gradient(135deg, #D4AF37, #F0D060)', color: '#000' }}
          >
            Criar conta no {SITE_NAME}
          </Link>
        </p>
      </article>

      <footer className="border-t px-5 py-8 text-sm" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
        <div className="max-w-3xl mx-auto flex flex-wrap gap-x-4 gap-y-2" style={{ color: '#9ca3af' }}>
          {links.map((item) => (
            <Link key={item.path} href={item.path} prefetch={false}>
              {item.keyword}
            </Link>
          ))}
          <Link href="/perguntas-frequentes" prefetch={false}>perguntas frequentes</Link>
          <Link href="/termos" prefetch={false}>termos</Link>
          <Link href="/privacidade" prefetch={false}>privacidade</Link>
        </div>
      </footer>
    </div>
  )
}
