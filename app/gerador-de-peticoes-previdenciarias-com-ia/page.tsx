import type { Metadata } from 'next'
import Link from 'next/link'
import { SeoArticle } from '@/components/seo/SeoArticle'
import type { FaqItem } from '@/lib/seo/faq'
import { pecasPorGrupo } from '@/lib/seo/pecas'
import { metadataFromRoute } from '@/lib/seo/page-metadata'
import { requirePublicRoute } from '@/lib/seo/site'

const route = requirePublicRoute('/gerador-de-peticoes-previdenciarias-com-ia')

export const metadata: Metadata = metadataFromRoute(route)

const faq: readonly FaqItem[] = [
  {
    id: 'fluxo',
    question: 'Como gerar petição previdenciária com IA no Marple?',
    answer:
      'Cadastre o cliente, escolha a peça no catálogo, gere o rascunho, revise e baixe em .docx ou PDF.',
  },
  {
    id: 'tipos',
    question: 'Quais tipos de peça existem hoje?',
    answer:
      'Os tipos são os do catálogo de agentes (salário-maternidade, aposentadorias, auxílios, BPC, pensão, recursos, documentos administrativos e do escritório). A lista abaixo replica o produto.',
  },
  {
    id: 'protocolo',
    question: 'A IA protocola a petição?',
    answer:
      'Não. O download é para o advogado revisar e protocolar pelos canais oficiais.',
  },
  {
    id: 'erro',
    question: 'O rascunho pode vir incompleto?',
    answer:
      'Sim. Faltam dados, o modelo pode errar e o texto exige conferência de fatos e documentos.',
  },
]

export default function Page() {
  const grupos = pecasPorGrupo()

  return (
    <SeoArticle
      path={route.path}
      h1="Gerador de petições previdenciárias com IA"
      description={route.description}
      relatedHref="/gerador-de-peticoes-com-ia"
      relatedLabel="como gerar petição com IA"
      faq={faq}
    >
      <p className="mb-6">
        Gerar petição previdenciária com IA no Marple segue o fluxo do aplicativo: cliente cadastrado,
        escolha da peça, rascunho, revisão e arquivo para o advogado. O gerador de petição
        previdenciária não envia nada ao INSS nem ao tribunal.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Fluxo real no aplicativo
      </h2>
      <p className="mb-4">
        O ponto de partida é a ficha do cliente e o catálogo de agentes. Você escolhe o tipo de
        documento, informa o que o formulário pede e solicita a geração. O resultado é um rascunho
        para leitura. Em seguida, o escritório exporta o texto em .docx ou PDF, conforme a função de
        download disponível na ferramenta.
      </p>
      <p className="mb-4">
        Há também o chat de IA, no qual o mesmo tipo de peça pode ser conduzido em conversa. Em
        qualquer caminho, a peça só sai do rascunho quando o advogado revisa.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Como funciona
      </h2>
      <ol className="list-decimal pl-5 space-y-2 mb-4">
        <li>Cadastre o cliente (identificação e dados do caso).</li>
        <li>Abra Petição / agentes e escolha a peça existente.</li>
        <li>Gere o rascunho com IA.</li>
        <li>Revise fatos, pedidos e documentos anexos.</li>
        <li>Baixe .docx ou PDF e protocolize pelos canais oficiais.</li>
      </ol>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Peças disponíveis hoje
      </h2>
      <p className="mb-4">
        A lista abaixo replica o catálogo de agentes do produto. Não incluímos teses, prazos nem
        artigos de lei — só o nome de cada peça habilitada.
      </p>
      {grupos.map((grupo) => (
        <div key={grupo.grupo} className="mb-5">
          <h3 className="text-white text-lg mb-2">{grupo.grupo}</h3>
          <ul className="list-disc pl-5 space-y-1 text-sm">
            {grupo.pecas.map((peca) => (
              <li key={peca}>{peca}</li>
            ))}
          </ul>
        </div>
      ))}

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Limites do gerador
      </h2>
      <p className="mb-4">
        Gerar petição com IA não elimina a conferência de CNIS, laudos, procurações e dados de
        contato. Se o cliente estiver incompleto, o rascunho nasce incompleto. O Marple não publica
        exemplos de tese nestas páginas.
      </p>
      <p className="mb-4">
        Para o contexto da IA no escritório previdenciário, veja{' '}
        <Link href="/ia-para-advogado-previdenciario" style={{ color: '#D4AF37' }}>
          IA para advogado previdenciário
        </Link>
        . Gestão:{' '}
        <Link href="/software-para-advogado-previdenciario" style={{ color: '#D4AF37' }}>
          sistema para advogado previdenciário
        </Link>
        . FAQ:{' '}
        <Link href="/perguntas-frequentes" style={{ color: '#D4AF37' }}>
          perguntas frequentes
        </Link>
        .
      </p>
    </SeoArticle>
  )
}
