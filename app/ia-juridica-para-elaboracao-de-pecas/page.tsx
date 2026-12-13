import type { Metadata } from 'next'
import Link from 'next/link'
import { SeoArticle } from '@/components/seo/SeoArticle'
import type { FaqItem } from '@/lib/seo/faq'
import { metadataFromRoute } from '@/lib/seo/page-metadata'
import { requirePublicRoute } from '@/lib/seo/site'

const route = requirePublicRoute('/ia-juridica-para-elaboracao-de-pecas')

export const metadata: Metadata = metadataFromRoute(route)

const faq: readonly FaqItem[] = [
  {
    id: 'o-que-e',
    question: 'O que é IA jurídica para elaboração de peças?',
    answer:
      'É o uso de modelos de linguagem para montar rascunhos de petições e documentos a partir dos dados que o escritório informa. A peça final depende da revisão do advogado.',
  },
  {
    id: 'sozinha',
    question: 'A IA jurídica elabora a peça sozinha?',
    answer:
      'Ela gera texto de apoio, não uma peça pronta para protocolo. Quem revisa fatos, pedidos e fundamentos é o advogado inscrito na OAB.',
  },
  {
    id: 'quem',
    question: 'Para quem serve essa IA jurídica?',
    answer:
      'Advogados em geral que buscam apoio na redação, com o Marple especializado em direito previdenciário. Uso previsto só para profissionais habilitados.',
  },
  {
    id: 'limites',
    question: 'Quais são os limites?',
    answer:
      'A IA não substitui o advogado, não assina, não protocola e não promete êxito. Pode errar; a conferência é obrigatória antes de qualquer uso.',
  },
]

export default function Page() {
  return (
    <SeoArticle
      path={route.path}
      h1="IA jurídica para elaboração de peças"
      description={route.description}
      honesty={{
        href: '/gerador-de-peticoes-com-ia',
        label: 'Ver como gerar petição com IA no fluxo do Marple',
      }}
      faq={faq}
    >
      <p className="mb-6">
        IA jurídica para elaboração de peças é o uso de inteligência artificial para transformar fatos e
        documentos do caso em rascunho de petição ou outro escrito. IA jurídica e IA jurídico são
        formas comuns de buscar essa ideia: a máquina propõe texto; o advogado decide o que vai ao
        protocolo.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        O que é IA jurídica, na prática
      </h2>
      <p className="mb-4">
        O escritório cadastra cliente, documentos e tipo de peça. O sistema devolve um rascunho
        estruturado para leitura e correção. Isso vale para elaboração de peças em sentido amplo —
        inicial, recurso, manifestação — sempre como minuta, não como parecer vinculante nem como
        substituto da assinatura profissional.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Como o Marple ajuda na elaboração de peças
      </h2>
      <p className="mb-4">
        No Marple, agentes de petição e o gerador com IA montam rascunhos previdenciários a partir do
        que você informa. Há chat de apoio e modelos do escritório. O fluxo esperado é gerar, revisar
        linha a linha, ajustar com o que só o advogado sabe do cliente e só então exportar ou
        protocolar por conta própria.
      </p>
      <p className="mb-4">
        O produto não promete resultado de benefício ou de ação e não elimina a necessidade de
        conferir fontes, prazos e documentos dos autos.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Para quem serve
      </h2>
      <p className="mb-4">
        Advogados em geral que querem apoio na redação podem usar o conceito de IA jurídica com
        revisão humana. O Marple hoje é voltado a{' '}
        <Link href="/ia-para-advogado-previdenciario" style={{ color: '#D4AF37' }}>
          IA para advogado previdenciário
        </Link>
        : catálogo de peças e fluxo pensados para previdência, sem afirmar cobertura plena de outras
        áreas.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Limites importantes
      </h2>
      <p className="mb-4">
        A ferramenta não substitui o advogado, não assina em seu nome e não garante desfecho de
        processo. Texto gerado pode conter erro ou omissão; a responsabilidade é de quem revisa e
        assina. Esses limites aparecem nos Termos de Uso do Marple.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Leia também
      </h2>
      <p className="mb-4">
        <Link href="/ia-para-advogados" style={{ color: '#D4AF37' }}>
          IA para advogados
        </Link>
        {' · '}
        <Link href="/gerador-de-peticoes-com-ia" style={{ color: '#D4AF37' }}>
          gerador de petições com IA
        </Link>
        {' · '}
        <Link href="/perguntas-frequentes" style={{ color: '#D4AF37' }}>
          perguntas frequentes
        </Link>
        {' · '}
        <Link href="/registro" style={{ color: '#D4AF37' }}>
          criar conta
        </Link>
        .
      </p>
    </SeoArticle>
  )
}