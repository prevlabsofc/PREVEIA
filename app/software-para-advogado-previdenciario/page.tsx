import type { Metadata } from 'next'
import Link from 'next/link'
import { SeoArticle } from '@/components/seo/SeoArticle'
import type { FaqItem } from '@/lib/seo/faq'
import { metadataFromRoute } from '@/lib/seo/page-metadata'
import { requirePublicRoute } from '@/lib/seo/site'

const route = requirePublicRoute('/software-para-advogado-previdenciario')

export const metadata: Metadata = metadataFromRoute(route)

const faq: readonly FaqItem[] = [
  {
    id: 'o-que-tem',
    question: 'O que o sistema para advogado previdenciário inclui?',
    answer:
      'Clientes, processos, tarefas, equipe, documentos, chat, financeiro (quando a permissão do escritório libera) e portal do cliente.',
  },
  {
    id: 'equipe',
    question: 'Dá para trabalhar em equipe?',
    answer:
      'Sim. Há escritório, convites e papéis. O plano Autônomo não abre equipe; planos com mais assentos permitem convites.',
  },
  {
    id: 'portal',
    question: 'Existe portal do cliente?',
    answer:
      'Sim. O escritório gera um link de portal para o cliente enviar arquivos e acompanhar etapas, com token — a página do portal não é indexada.',
  },
  {
    id: 'so-previdenciario',
    question: 'O sistema é só previdenciário?',
    answer:
      'O Marple é especializado em advocacia previdenciária. Não descrevemos módulos de outras áreas.',
  },
]

export default function Page() {
  return (
    <SeoArticle
      path={route.path}
      h1="Software para advogado previdenciário"
      description={route.description}
      relatedHref="/software-juridico-para-advogados"
      relatedLabel="o que um sistema jurídico costuma ter"
      faq={faq}
    >
      <p className="mb-6">
        Software para advogado previdenciário, no Marple, é o sistema jurídico previdenciário que
        junta produção de peças e gestão de escritório. Não é um site institucional genérico: o
        conjunto ativo cobre clientes, processos, tarefas, equipe, chat, documentos, financeiro e
        portal do cliente.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Gestão de escritório previdenciário
      </h2>
      <p className="mb-4">
        A ficha do cliente concentra dados, documentos e atalhos para petição. Processos e prazos
        existem como módulos próprios. Tarefas e chat interno organizam o trabalho da equipe.
        Configurações guardam dados profissionais, logo e preferências do escritório.
      </p>
      <p className="mb-4">
        Modelos prontos e modelos do escritório ficam no menu autenticado. Jurisprudência e chat de
        IA apoiam a pesquisa e o rascunho. Nada disso dispensa a revisão de quem assina a peça.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Equipe, financeiro e portal
      </h2>
      <p className="mb-4">
        Escritório e equipe permitem convites quando o plano tem mais de um assento. Financeiro
        aparece para quem tem permissão no escritório — não inventamos um ERP completo além do que
        o menu já expõe. O portal do cliente usa link com token para envio de arquivos e recados;
        é área privada, fora do sitemap.
      </p>
      <p className="mb-4">
        WhatsApp e outras integrações dependem de configuração de ambiente. Estas páginas públicas
        não tratam canais incompletos como se estivessem ligados para todo mundo.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Como funciona
      </h2>
      <ol className="list-decimal pl-5 space-y-2 mb-4">
        <li>Crie a conta e informe os dados do advogado e do escritório.</li>
        <li>Cadastre clientes e, se houver, convide a equipe.</li>
        <li>Abra processos, tarefas e documentos conforme o caso.</li>
        <li>Use petição ou chat para rascunhar, sempre com revisão.</li>
        <li>Quando fizer sentido, envie o link do portal ao cliente.</li>
      </ol>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        O que o sistema não é
      </h2>
      <p className="mb-4">
        Não é um substituto do advogado nem um ranking de escritórios. Não publicamos número de
        usuários nem casos de êxito. O objetivo desta página é descrever o software para quem busca
        um sistema para advogado previdenciário.
      </p>
      <p className="mb-4">
        Peças:{' '}
        <Link href="/gerador-de-peticoes-previdenciarias-com-ia" style={{ color: '#D4AF37' }}>
          gerador de petições previdenciárias com IA
        </Link>
        . IA:{' '}
        <Link href="/ia-para-advogado-previdenciario" style={{ color: '#D4AF37' }}>
          IA para advogado previdenciário
        </Link>
        .{' '}
        <Link href="/perguntas-frequentes" style={{ color: '#D4AF37' }}>
          Perguntas frequentes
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
