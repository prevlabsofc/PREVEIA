import type { Metadata } from 'next'
import Link from 'next/link'
import { SeoArticle } from '@/components/seo/SeoArticle'
import type { FaqItem } from '@/lib/seo/faq'
import { SEO_PAGINA_CONTRATOS_PUBLICADA } from '@/lib/seo/flags'
import { metadataFromRoute } from '@/lib/seo/page-metadata'
import { requirePublicRoute } from '@/lib/seo/site'

const route = requirePublicRoute('/gerador-de-contratos-e-honorarios')

export const metadata: Metadata = metadataFromRoute(route)

const faq: readonly FaqItem[] = [
  {
    id: 'contem',
    question: 'O que um contrato de honorários advocatícios costuma conter?',
    answer:
      'Em termos estruturais: partes, objeto, forma de pagamento e regras de rescisão. Valores e percentuais são definidos pelo advogado.',
  },
  {
    id: 'procuracao',
    question: 'Procuração entra no mesmo fluxo?',
    answer:
      'No Marple, contrato e procuração são documentos distintos, preenchidos com dados do cliente e do escritório, sempre com revisão.',
  },
  {
    id: 'flag',
    question: 'Esta página já está pública para busca?',
    answer:
      'Só depois da aprovação dos modelos genéricos. Até lá permanece noindex e fora do sitemap.',
  },
]

export default function Page() {
  return (
    <SeoArticle
      path={route.path}
      h1="Gerador de contrato de honorários"
      description={route.description}
      honesty={{
        href: SEO_PAGINA_CONTRATOS_PUBLICADA
          ? '/contrato-de-honorarios-e-procuracao-previdenciario'
          : '/software-para-advogado-previdenciario',
        label: SEO_PAGINA_CONTRATOS_PUBLICADA
          ? 'Ver contrato e procuração no Marple previdenciário'
          : 'Ver o sistema para advogado previdenciário',
      }}
      faq={faq}
    >
      <p className="mb-6">
        Gerar contratos no dia a dia do escritório costuma ser preencher um modelo de honorários
        advocatícios e, quando preciso, uma procuração. Um gerador de contrato de honorários não
        define o preço do serviço: ele organiza partes, objeto e forma de pagamento para o
        advogado revisar.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Estrutura geral — sem valores
      </h2>
      <p className="mb-4">
        Em termos estruturais, um contrato de honorários advocatícios identifica as partes, descreve
        o objeto (o que será feito), registra a forma de pagamento combinada e prevê rescisão. Esta
        página não informa percentuais, tetos nem valores.
        {/* TODO-VALIDAR: Fernando — não citar lei, tabelas ou normas da OAB até validação. */}
      </p>
      <p className="mb-4">
        A procuração, à parte, nomeia o outorgante e o outorgado e descreve poderes. Também exige
        revisão: um campo preenchido automaticamente ainda pode estar desatualizado.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Como funciona
      </h2>
      <ol className="list-decimal pl-5 space-y-2 mb-4">
        <li>Cadastre as partes (cliente e escritório).</li>
        <li>Escolha o modelo de contrato ou de procuração.</li>
        <li>Gere o documento com os campos preenchidos.</li>
        <li>Revise objeto, pagamento e poderes.</li>
        <li>Assine pelos meios que o escritório já usa.</li>
      </ol>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        O que não fazer
      </h2>
      <p className="mb-4">
        Não trate o gerador como fonte de honorários “padrão”. Não publique o arquivo sem ler.
        Não misture procuração e contrato como se fossem o mesmo instrumento.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        No Marple
      </h2>
      <p className="mb-4">
        {/* TODO-VALIDAR: Fernando aprova modelos genéricos → SEO_PAGINA_CONTRATOS_PUBLICADA = true */}
        No produto existem tipos de contrato de honorários, contrato de serviços e procuração, com
        preenchimento a partir da ficha. Os modelos genéricos ainda aguardam aprovação; por isso
        esta URL e a página previdenciária correspondente sobem juntas só depois da flag. Enquanto
        a flag estiver desligada, não há links para cá nas demais páginas públicas.
      </p>
      <p className="mb-4">
        {SEO_PAGINA_CONTRATOS_PUBLICADA ? (
          <>
            O detalhe previdenciário fica em{' '}
            <Link href="/contrato-de-honorarios-e-procuracao-previdenciario" style={{ color: '#D4AF37' }}>
              contrato de honorários e procuração previdenciária
            </Link>
            .{' '}
          </>
        ) : null}
        FAQ:{' '}
        <Link href="/perguntas-frequentes" style={{ color: '#D4AF37' }}>
          perguntas frequentes
        </Link>
        .
      </p>
    </SeoArticle>
  )
}
