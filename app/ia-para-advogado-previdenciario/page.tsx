import type { Metadata } from 'next'
import Link from 'next/link'
import { SeoArticle } from '@/components/seo/SeoArticle'
import type { FaqItem } from '@/lib/seo/faq'
import { metadataFromRoute } from '@/lib/seo/page-metadata'
import { requirePublicRoute } from '@/lib/seo/site'

const route = requirePublicRoute('/ia-para-advogado-previdenciario')

export const metadata: Metadata = metadataFromRoute(route)

const faq: readonly FaqItem[] = [
  {
    id: 'o-que-faz',
    question: 'O que a IA para advogado previdenciário faz no Marple?',
    answer:
      'Apoia a redação de rascunhos, organiza informações do caso e responde no chat. O advogado revisa cada trecho antes de usar.',
  },
  {
    id: 'o-que-nao',
    question: 'O que essa IA não faz?',
    answer:
      'Não substitui o advogado, não assina peça, não protocola e não promete resultado de benefício ou de ação.',
  },
  {
    id: 'lgpd',
    question: 'Quem é controlador e quem é operador?',
    answer:
      'Nos Termos, o escritório/advogado é controlador dos dados dos clientes e o Marple atua como operador para prestar o serviço.',
  },
  {
    id: 'revisao',
    question: 'A revisão é obrigatória?',
    answer:
      'Sim. Petições e respostas de chat são sugestões. A responsabilidade profissional é de quem revisa e assina.',
  },
]

export default function Page() {
  return (
    <SeoArticle
      path={route.path}
      h1="IA para direito previdenciário e advogado previdenciário"
      description={route.description}
      relatedHref="/ia-para-advogados"
      relatedLabel="o que é IA para advogados"
      relatedIntro="Saiba mais sobre IA para advogados"
      faq={faq}
    >
      <p className="mb-6">
        IA para direito previdenciário, no Marple, é um conjunto de funções de apoio a quem atua como
        advogado previdenciário: rascunho de peças, organização do caso e conversa no chat. A
        inteligência artificial previdenciária não decide o direito do cliente nem substitui a OAB de
        quem protocola.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        IA para direito previdenciário: o que o Marple faz
      </h2>
      <p className="mb-4">
        A IA jurídica do produto trabalha sobre o que o escritório cadastra: cliente, documentos e
        tipo de peça. Ela propõe texto para revisão, ajuda a localizar informações já salvas e
        responde perguntas de apoio no chat. O uso previsto é acelerar o rascunho, não entregar peça
        pronta para protocolo sem leitura humana.
      </p>
      <p className="mb-4">
        Há fluxo de petição (escolha do agente, geração e download), cadastro de clientes e
        processos, e modelos prontos do escritório. Tudo isso permanece sob o controle do advogado
        logado no escritório.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        O que a IA jurídica não faz
      </h2>
      <p className="mb-4">
        A ferramenta não substitui o advogado, não garante resultado e não assume a assinatura da
        peça. Ela pode errar fatos, misturar trechos ou sugerir fundamentos que precisam de
        conferência. Quem usa o Marple continua responsável pelo que envia ao INSS, ao JEF ou a
        qualquer órgão.
      </p>
      <p className="mb-4">
        Também não há, nestas páginas, promessa de volume de peças, ranking ou selo de qualidade.
        O produto descreve o que existe no software, não um resultado de demanda.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Revisão obrigatória
      </h2>
      <p className="mb-4">
        Os Termos de Uso tratam o Marple como ferramenta de apoio e aceleração. Cálculos, citações e
        textos gerados são sugestões. O advogado revisa, valida e assina antes de qualquer uso
        profissional. Esse limite vale para petição, chat e documentos preenchidos a partir de
        modelos.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Como funciona
      </h2>
      <ol className="list-decimal pl-5 space-y-2 mb-4">
        <li>Crie a conta e complete os dados do escritório.</li>
        <li>Cadastre o cliente e os documentos do caso.</li>
        <li>Escolha a peça ou abra o chat de IA.</li>
        <li>Gere o rascunho e revise o conteúdo.</li>
        <li>Baixe o arquivo e protocolize você mesmo, se for o caso.</li>
      </ol>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Dados, LGPD e papéis
      </h2>
      <p className="mb-4">
        A Política de Privacidade e os Termos descrevem o escritório como controlador dos dados dos
        clientes e o Marple como operador. O tratamento existe para prestar o SaaS (cadastro,
        documentos, IA, portal e comunicações essenciais). O encarregado indicado é
        privacidade@marple.com.br. Não descrevemos aqui políticas de treino de fornecedores de
        modelo.
      </p>
      <p className="mb-4">
        Detalhes do gerador de peças estão em{' '}
        <Link href="/gerador-de-peticoes-previdenciarias-com-ia" style={{ color: '#D4AF37' }}>
          gerador de petições previdenciárias com IA
        </Link>
        . A gestão do escritório está em{' '}
        <Link href="/software-para-advogado-previdenciario" style={{ color: '#D4AF37' }}>
          sistema para advogado previdenciário
        </Link>
        . Visão geral da marca:{' '}
        <Link href="/sobre" style={{ color: '#D4AF37' }}>
          sobre o Marple
        </Link>
        {' e '}
        <Link href="/perguntas-frequentes" style={{ color: '#D4AF37' }}>
          perguntas frequentes
        </Link>
        .
      </p>
    </SeoArticle>
  )
}
