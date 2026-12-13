import type { Metadata } from 'next'
import Link from 'next/link'
import { SeoArticle } from '@/components/seo/SeoArticle'
import type { FaqItem } from '@/lib/seo/faq'
import { metadataFromRoute } from '@/lib/seo/page-metadata'
import { requirePublicRoute } from '@/lib/seo/site'

const route = requirePublicRoute('/gerador-de-peticoes-com-ia')

export const metadata: Metadata = metadataFromRoute(route)

const faq: readonly FaqItem[] = [
  {
    id: 'como',
    question: 'Como gerar petição com IA?',
    answer:
      'Informe os dados do caso, gere o rascunho, revise e protocolize você mesmo. A IA não assina a peça.',
  },
  {
    id: 'boas-praticas',
    question: 'Quais boas práticas de revisão?',
    answer:
      'Conferir partes, pedidos, documentos e qualquer trecho que pareça genérico ou inventado.',
  },
  {
    id: 'limites',
    question: 'Quais são os limites da IA jurídica na elaboração de peças?',
    answer:
      'Pode haver erro, omissão e texto que não combina com a prova. Sem revisão, o risco é do advogado.',
  },
  {
    id: 'ia-juridico',
    question: 'Gerador de petições e IA jurídico: é a mesma coisa?',
    answer:
      'No uso comum, sim: ferramenta que monta rascunho a partir dos dados do caso. O advogado revisa antes de protocolar.',
  },
]

export default function Page() {
  return (
    <SeoArticle
      path={route.path}
      h1="Gerador de petições com IA jurídica"
      description={route.description}
      honesty={{
        href: '/gerador-de-peticoes-previdenciarias-com-ia',
        label: 'Ver o gerador de petições previdenciárias com IA',
      }}
      faq={faq}
    >
      <p className="mb-6">
        Gerar petição com IA jurídica é pedir a um modelo que monte um rascunho a partir dos dados do
        caso. Um gerador de petições com IA não protocola e não substitui a leitura. Na elaboração de
        peças, o uso profissional só começa depois que o advogado revisa — termos como IA jurídico ou
        IA jurídica descrevem esse mesmo apoio à redação.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Elaboração de peças: o fluxo em geral
      </h2>
      <p className="mb-4">
        Dados do caso entram (partes, fatos, documentos). O sistema devolve um rascunho. A revisão
        corrige nomes, pedidos e trechos sem prova. O protocolo continua sendo ato do advogado no
        sistema do órgão. Petição com inteligência artificial, nesse desenho, é etapa de redação —
        não de representação.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Boas práticas de revisão
      </h2>
      <p className="mb-4">
        Leia o texto do começo ao fim. Marque o que não está nos autos. Confira números, datas e
        grafia de nomes. Se o modelo citar fundamento, abra a fonte. Se faltar documento, complete
        a ficha e gere de novo ou edite na mão. Não publique peça só porque o layout ficou
        apresentável.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Limites da IA
      </h2>
      <p className="mb-4">
        O modelo pode inventar trechos, misturar clientes se o contexto estiver errado ou ignorar
        um indeferimento que só está no PDF. Por isso o gerador é apoio. Escritórios que tratam o
        rascunho como minuta obrigatória de revisão reduzem surpresa na hora de assinar.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Como funciona
      </h2>
      <ol className="list-decimal pl-5 space-y-2 mb-4">
        <li>Reúna dados e documentos do caso.</li>
        <li>Gere o rascunho no gerador ou no chat.</li>
        <li>Revise fatos, pedidos e anexos.</li>
        <li>Exporte o arquivo.</li>
        <li>Protocolize pelos canais oficiais.</li>
      </ol>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        No Marple
      </h2>
      <p className="mb-4">
        No Marple o fluxo real é cadastrar o cliente, escolher a peça do catálogo previdenciário,
        gerar, revisar e baixar .docx ou PDF. A lista de peças e o passo a passo estão em{' '}
        <Link href="/gerador-de-peticoes-previdenciarias-com-ia" style={{ color: '#D4AF37' }}>
          gerador de petições previdenciárias com IA
        </Link>
        .
      </p>
      <p className="mb-4">
        Também:{' '}
        <Link href="/ia-juridica-para-elaboracao-de-pecas" style={{ color: '#D4AF37' }}>
          IA jurídica para elaboração de peças
        </Link>
        ,{' '}
        <Link href="/perguntas-frequentes" style={{ color: '#D4AF37' }}>
          perguntas frequentes
        </Link>
        {' e '}
        <Link href="/registro" style={{ color: '#D4AF37' }}>
          criar conta
        </Link>
        .
      </p>
    </SeoArticle>
  )
}
