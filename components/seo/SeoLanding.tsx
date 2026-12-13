import Link from 'next/link'
import { JsonLd } from '@/components/seo/JsonLd'
import { FAQ_PUBLICA } from '@/lib/seo/faq'
import { faqPageSchema, softwareApplicationSchema } from '@/lib/seo/schemas'
import { routesByAudience } from '@/lib/seo/site'

export function SeoLanding() {
  const gerais = routesByAudience('geral')
  const especificas = routesByAudience('especifico')

  return (
    <section
      className="relative z-10 px-4 sm:px-6 md:px-10 py-12"
      style={{ background: '#050505', color: '#d4d4d4' }}
      aria-label="Conteúdo e links do Marple"
    >
      <JsonLd data={softwareApplicationSchema()} />
      <JsonLd data={faqPageSchema(FAQ_PUBLICA)} />

      <div className="max-w-6xl mx-auto">
        <h2
          className="text-white text-2xl mb-3"
          style={{ fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 700 }}
        >
          Conteúdo para quem pesquisa o Marple
        </h2>
        <p className="text-sm mb-8 max-w-3xl leading-relaxed">
          O Marple é uma plataforma de IA de apoio ao advogado previdenciário: rascunho de petições,
          organização de clientes e processos e modelos de documentos. O profissional revisa e assina.
          Abaixo, páginas com texto próprio — sem repetir a landing.
        </p>

        <div className="grid gap-8 md:grid-cols-2">
          <div>
            <h3 className="text-white text-lg mb-3">Para advogados em geral</h3>
            <ul className="space-y-2 text-sm">
              {gerais.map((item) => (
                <li key={item.path}>
                  <Link href={item.path} prefetch={false} style={{ color: '#D4AF37' }}>
                    {item.titleAbsolute}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-white text-lg mb-3">Para advogados previdenciários</h3>
            <ul className="space-y-2 text-sm">
              {especificas.map((item) => (
                <li key={item.path}>
                  <Link href={item.path} prefetch={false} style={{ color: '#D4AF37' }}>
                    {item.titleAbsolute}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="mt-8 text-sm">
          <Link href="/sobre" prefetch={false} style={{ color: '#D4AF37' }}>
            Sobre o Marple
          </Link>
          {' · '}
          <Link href="/perguntas-frequentes" prefetch={false} style={{ color: '#D4AF37' }}>
            Perguntas frequentes
          </Link>
          {' · '}
          <Link href="/registro" prefetch={false} style={{ color: '#D4AF37' }}>
            Criar conta
          </Link>
        </p>
      </div>
    </section>
  )
}
