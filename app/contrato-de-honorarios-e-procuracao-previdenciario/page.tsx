import type { Metadata } from 'next'
import Link from 'next/link'
import { SeoArticle } from '@/components/seo/SeoArticle'
import type { FaqItem } from '@/lib/seo/faq'
import { metadataFromRoute } from '@/lib/seo/page-metadata'
import { requirePublicRoute } from '@/lib/seo/site'

const route = requirePublicRoute('/contrato-de-honorarios-e-procuracao-previdenciario')

export const metadata: Metadata = metadataFromRoute(route)

const faq: readonly FaqItem[] = [
  {
    id: 'o-que-preenche',
    question: 'O que o Marple preenche no contrato e na procuração?',
    answer:
      'Dados já cadastrados do cliente e do escritório (nome, documento, OAB, endereço), nos campos do modelo. O advogado revisa o PDF ou .docx.',
  },
  {
    id: 'aprovacao',
    question: 'Os modelos genéricos já estão aprovados?',
    answer:
      'Os modelos genéricos ainda aguardam aprovação interna. Esta página permanece noindex até essa aprovação.',
  },
  {
    id: 'valores',
    question: 'O Marple define honorários?',
    answer:
      'Não. Percentuais e valores são do advogado. Não publicamos tetos nem tabelas nesta página.',
  },
]

export default function Page() {
  return (
    <SeoArticle
      path={route.path}
      h1="Contrato de honorários e procuração previdenciária"
      description={route.description}
      relatedHref="/gerador-de-contratos-e-honorarios"
      relatedLabel="estrutura geral de um contrato de honorários"
      faq={faq}
    >
      <p className="mb-6">
        Gerar contrato de honorários e procuração previdenciária no Marple significa preencher
        modelos com dados do cliente e do escritório. O advogado revisa o texto. Esta página descreve
        o produto; não ensina cláusulas nem cita lei.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Modelos prontos no escritório
      </h2>
      <p className="mb-4">
        No catálogo existem agentes de contrato de honorários (percentual e valor fixo) e procuração
        INSS, além de tipos de documento de contrato de serviços, contrato de honorários e
        procuração na ficha do cliente. O preenchimento usa variáveis como nome, CPF, OAB e
        endereço já salvos.
      </p>
      <p className="mb-4">
        {/* TODO-VALIDAR: Fernando aprova os modelos genéricos → SEO_PAGINA_CONTRATOS_PUBLICADA = true */}
        Os modelos genéricos ainda aguardam aprovação. Enquanto isso, a página não entra no sitemap
        nem recebe links internos das demais URLs públicas.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Como funciona
      </h2>
      <ol className="list-decimal pl-5 space-y-2 mb-4">
        <li>Cadastre o cliente e confira os dados do escritório.</li>
        <li>Escolha contrato de honorários ou procuração.</li>
        <li>Gere o documento com os campos preenchidos.</li>
        <li>Revise cláusulas, valores e poderes.</li>
        <li>Baixe o arquivo e colha as assinaturas pelos seus meios.</li>
      </ol>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        O que esta página não faz
      </h2>
      <p className="mb-4">
        Não informamos percentuais, tetos ou honorários sugeridos. Não comparamos tabelas. O
        contrato de honorários previdenciário, na prática do escritório, continua sendo ato do
        advogado.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Relação com o restante do produto
      </h2>
      <p className="mb-4">
        Petições seguem outro fluxo, descrito em{' '}
        <Link href="/gerador-de-peticoes-previdenciarias-com-ia" style={{ color: '#D4AF37' }}>
          gerador de petições previdenciárias com IA
        </Link>
        . A gestão de clientes está em{' '}
        <Link href="/software-para-advogado-previdenciario" style={{ color: '#D4AF37' }}>
          sistema para advogado previdenciário
        </Link>
        .
      </p>
    </SeoArticle>
  )
}
