import type { Metadata } from 'next'
import Link from 'next/link'
import { SeoArticle } from '@/components/seo/SeoArticle'
import type { FaqItem } from '@/lib/seo/faq'
import { metadataFromRoute } from '@/lib/seo/page-metadata'
import { requirePublicRoute } from '@/lib/seo/site'

const route = requirePublicRoute('/ia-para-advogados')

export const metadata: Metadata = metadataFromRoute(route)

const faq: readonly FaqItem[] = [
  {
    id: 'definicao',
    question: 'O que é IA para advogados?',
    answer:
      'É o uso de modelos de linguagem para rascunhar textos, organizar o caso e apoiar pesquisas. Não substitui a inscrição na OAB nem a revisão da peça.',
  },
  {
    id: 'faz-bem',
    question: 'O que a IA jurídica faz bem na elaboração de peças?',
    answer:
      'Rascunho de petições e documentos, sumarização de anexos do caso e organização do que o escritório já cadastrou. IA jurídico, no vocabulário de busca, refere-se ao mesmo tipo de apoio.',
  },
  {
    id: 'nao-faz',
    question: 'O que a IA no direito não faz?',
    answer:
      'Não assina, não protocola, não elimina conferência de fontes e pode errar. O advogado permanece responsável.',
  },
  {
    id: 'escolher',
    question: 'Como escolher uma ferramenta de IA jurídica?',
    answer:
      'Veja cobertura do que você realmente usa, se o fluxo exige revisão humana, segurança e LGPD, suporte e preço. Não usamos ranking de marcas.',
  },
]

export default function Page() {
  return (
    <SeoArticle
      path={route.path}
      h1="IA para advogados e IA jurídica: o que é e como usar"
      description={route.description}
      honesty={{
        href: '/ia-para-advogado-previdenciario',
        label: 'Ver a IA para advogado previdenciário no Marple',
      }}
      faq={faq}
    >
      <p className="mb-6">
        IA para advogados é o uso de inteligência artificial para apoiar o trabalho jurídico —
        rascunho, organização e pesquisa de apoio. IA jurídica, IA direito e IA no direito são
        nomes da mesma ideia: a máquina sugere; o advogado decide. Advocacia e inteligência
        artificial só funcionam juntas com revisão.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        O que é IA jurídica
      </h2>
      <p className="mb-4">
        Na prática, um modelo de linguagem recebe fatos e documentos que o escritório envia e
        devolve texto. Isso pode ser um parágrafo de petição, um resumo de anexo ou uma resposta
        em chat. A qualidade depende dos dados de entrada e da revisão de quem conhece o caso.
      </p>
      <p className="mb-4">
        Inteligência artificial para advogados não cria uma nova profissão e não autoriza leigo a
        protocolar. Os Termos do Marple restringem o uso a advogados inscritos na OAB.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        O que ela faz bem — e o que não faz
      </h2>
      <p className="mb-4">
        Faz bem: rascunho a partir de dados estruturados, organização do que já está no sistema e
        apoio a perguntas sobre o próprio caso. Não faz: substituir o advogado, garantir êxito,
        conferir automaticamente todas as fontes nem eliminar erro. A IA pode errar com segurança
        aparente; por isso a conferência é parte do método, não um extra.
      </p>
      {/* TODO-VALIDAR: se Fernando quiser citar recomendação ou norma da OAB sobre uso de IA, incluir só após validação. */}

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Critérios para escolher uma ferramenta
      </h2>
      <p className="mb-4">
        Cobertura: a ferramenta gera o tipo de peça que o escritório realmente usa? Revisão
        humana: o fluxo deixa claro que o rascunho precisa de leitura? Segurança e LGPD: quem é
        controlador e operador está escrito? Suporte: existe canal de contato? Preço: o plano
        cabe no volume do escritório? Esta lista não cita outras marcas.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Como funciona (uso responsável)
      </h2>
      <ol className="list-decimal pl-5 space-y-2 mb-4">
        <li>Reúna fatos e documentos do caso no sistema.</li>
        <li>Peça o rascunho ou a resposta de apoio.</li>
        <li>Confira nomes, datas, pedidos e fontes.</li>
        <li>Ajuste o texto com o que só o advogado sabe do cliente.</li>
        <li>Assine e protocolize pelos canais oficiais.</li>
      </ol>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        No Marple
      </h2>
      <p className="mb-4">
        O Marple aplica IA jurídica ao recorte previdenciário: agentes de petição, chat e
        organização de clientes. Não afirmamos cobertura de outras áreas.
        {/* TODO-INTEGRACAO: outras áreas no roadmap só entram neste texto depois de existirem no produto. */}
      </p>
      <p className="mb-4">
        Leia{' '}
        <Link href="/ia-juridica-para-elaboracao-de-pecas" style={{ color: '#D4AF37' }}>
          IA jurídica para elaboração de peças
        </Link>
        ,{' '}
        <Link href="/ia-para-advogado-previdenciario" style={{ color: '#D4AF37' }}>
          IA para advogado previdenciário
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
