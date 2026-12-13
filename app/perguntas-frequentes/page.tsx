import type { Metadata } from 'next'
import Link from 'next/link'
import { JsonLd } from '@/components/seo/JsonLd'
import { FAQ_PUBLICA } from '@/lib/seo/faq'
import { metadataFromRoute } from '@/lib/seo/page-metadata'
import { breadcrumbSchema, faqPageSchema, webPageSchema } from '@/lib/seo/schemas'
import { requirePublicRoute } from '@/lib/seo/site'

const route = requirePublicRoute('/perguntas-frequentes')

export const metadata: Metadata = metadataFromRoute(route)

export default function Page() {
  return (
    <div className="min-h-screen" style={{ background: '#050505', color: '#e5e5e5' }}>
      <JsonLd
        data={webPageSchema({
          path: route.path,
          name: 'Perguntas frequentes',
          description: route.description,
        })}
      />
      <JsonLd
        data={breadcrumbSchema([
          { name: 'Home', path: '/' },
          { name: 'Perguntas frequentes', path: route.path },
        ])}
      />
      <JsonLd data={faqPageSchema(FAQ_PUBLICA)} />

      <header
        className="flex items-center justify-between gap-4 px-5 py-4"
        style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}
      >
        <Link href="/" className="text-xl" style={{ fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 700 }}>
          <span className="text-white">Mar</span>
          <span style={{ color: '#D4AF37' }}>ple</span>
        </Link>
        <Link href="/registro" style={{ color: '#D4AF37' }}>
          Criar conta
        </Link>
      </header>

      <main className="max-w-3xl mx-auto px-5 py-10">
        <p className="text-xs mb-4" style={{ color: '#9ca3af' }}>
          <Link href="/">Home</Link> › Perguntas frequentes
        </p>
        <h1
          className="text-white text-3xl md:text-4xl mb-4"
          style={{ fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 700 }}
        >
          Perguntas frequentes
        </h1>
        <p className="mb-10 text-sm" style={{ color: '#c4c4c4' }}>
          Respostas curtas sobre o produto Marple. Textos jurídicos, honorários e comparação com
          outras marcas não entram aqui.
        </p>
        {FAQ_PUBLICA.map((item) => (
          <section key={item.id} className="mb-8">
            <h2 className="text-white text-xl mb-2">{item.question}</h2>
            <p className="text-sm leading-relaxed" style={{ color: '#c4c4c4' }}>
              {item.answer}
            </p>
          </section>
        ))}
        <p className="mt-10 text-sm">
          <Link href="/sobre" style={{ color: '#D4AF37' }}>
            Sobre o Marple
          </Link>
          {' · '}
          <Link href="/ia-juridica-para-elaboracao-de-pecas" style={{ color: '#D4AF37' }}>
            IA jurídica para elaboração de peças
          </Link>
          {' · '}
          <Link href="/ia-para-advogado-previdenciario" style={{ color: '#D4AF37' }}>
            IA para advogado previdenciário
          </Link>
          {' · '}
          <Link href="/registro" style={{ color: '#D4AF37' }}>
            Criar conta
          </Link>
        </p>
      </main>
    </div>
  )
}
