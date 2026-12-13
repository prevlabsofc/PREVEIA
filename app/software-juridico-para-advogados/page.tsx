import type { Metadata } from 'next'
import Link from 'next/link'
import { SeoArticle } from '@/components/seo/SeoArticle'
import type { FaqItem } from '@/lib/seo/faq'
import { metadataFromRoute } from '@/lib/seo/page-metadata'
import { requirePublicRoute } from '@/lib/seo/site'

const route = requirePublicRoute('/software-juridico-para-advogados')

export const metadata: Metadata = metadataFromRoute(route)

const faq: readonly FaqItem[] = [
  {
    id: 'o-que-e',
    question: 'O que é um sistema jurídico?',
    answer:
      'É o software com o qual o escritório organiza clientes, processos, tarefas, equipe, documentos e, em muitos casos, financeiro.',
  },
  {
    id: 'deve-ter',
    question: 'O que um software para advogados deve ter?',
    answer:
      'Cadastro de clientes, processos, tarefas, controle de equipe, documentos, segurança de acesso e um fluxo claro de responsabilidade sobre os dados.',
  },
  {
    id: 'marple',
    question: 'O Marple é um sistema para escritório de advocacia de qualquer área?',
    answer:
      'Não. O Marple é especializado em advocacia previdenciária. Não afirmamos módulos de outras áreas.',
  },
]

export default function Page() {
  return (
    <SeoArticle
      path={route.path}
      h1="Sistema jurídico para advogados"
      description={route.description}
      honesty={{
        href: '/software-para-advogado-previdenciario',
        label: 'Ver o sistema para advogado previdenciário',
      }}
      faq={faq}
    >
      <p className="mb-6">
        Sistema jurídico, software jurídico e software para advogados descrevem a mesma necessidade:
        um lugar para a gestão de escritório de advocacia — pessoas, prazos, arquivos e equipe —
        sem misturar isso com marketing vazio. Esta página explica o que esse tipo de sistema
        costuma reunir; o Marple entra só no bloco específico.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        O que um sistema para escritório de advocacia deve ter
      </h2>
      <p className="mb-4">
        Clientes: ficha única, documentos e histórico. Processos: identificação e andamento que o
        escritório registra. Tarefas: o que cada pessoa precisa fazer. Equipe: convites e papéis.
        Documentos: modelos e arquivos do caso. Financeiro: pelo menos o que o escritório já
        controla internamente. Segurança: login, isolamento por escritório e política de
        privacidade legível.
      </p>
      <p className="mb-4">
        Sem esses blocos, o “sistema” vira só um editor de texto. Com eles, a gestão de escritório
        de advocacia fica rastreável — ainda assim, a decisão jurídica continua humana.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Documentos e segurança
      </h2>
      <p className="mb-4">
        Modelos só ajudam se os dados do cliente preencherem campos certos e alguém revisar o
        resultado. Segurança, no mínimo, significa acesso autenticado, links de portal com token e
        papéis claros na LGPD: o escritório como controlador dos dados dos clientes.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Como funciona (adoção)
      </h2>
      <ol className="list-decimal pl-5 space-y-2 mb-4">
        <li>Mapeie o que o escritório já faz em planilha ou pasta.</li>
        <li>Cadastre clientes e equipe no sistema.</li>
        <li>Passe processos, tarefas e documentos para o mesmo lugar.</li>
        <li>Defina quem revisa peças geradas com apoio de IA.</li>
        <li>Revise acessos e a política de retenção de arquivos.</li>
      </ol>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        No Marple
      </h2>
      <p className="mb-4">
        Hoje existem, no produto autenticado: clientes, processos, tarefas, equipe/escritório,
        documentos, modelos, chat, prazos, financeiro (com permissão) e portal do cliente. O recorte
        é previdenciário. Detalhes em{' '}
        <Link href="/software-para-advogado-previdenciario" style={{ color: '#D4AF37' }}>
          software para advogado previdenciário
        </Link>
        .
      </p>
      <p className="mb-4">
        <Link href="/perguntas-frequentes" style={{ color: '#D4AF37' }}>
          Perguntas frequentes
        </Link>
        {' · '}
        <Link href="/registro" style={{ color: '#D4AF37' }}>
          Criar conta
        </Link>
      </p>
    </SeoArticle>
  )
}
