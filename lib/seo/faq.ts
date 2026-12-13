import { nomesPecasCatalogo } from '@/lib/seo/pecas'
import { SITE_EMAIL_PRIVACIDADE, SITE_EMAIL_SUPORTE } from '@/lib/seo/site'

export type FaqItem = {
  id: string
  question: string
  answer: string
}

function listaPecasResumo(): string {
  const nomes = nomesPecasCatalogo()
  const amostra = nomes.slice(0, 8).join(', ')
  return `${amostra}, entre outras peças do catálogo previdenciário do Marple`
}

/**
 * Fonte única da FAQ pública (página, JSON-LD e llms-full.txt).
 * A pergunta sobre critérios de escolha contém a palavra "melhor"; a resposta não afirma
 * que o Marple é o melhor — o grep de checagem deve ignorar essa pergunta.
 */
export const FAQ_PUBLICA: readonly FaqItem[] = [
  {
    id: 'o-que-e',
    question: 'O que é o Marple?',
    answer:
      'O Marple é uma plataforma de inteligência artificial de apoio a advogados previdenciários para rascunho de peças, organização de clientes e processos e modelos de documentos. O advogado revisa e assina o que for usar.',
  },
  {
    id: 'marple-e-o-que',
    question: 'Marple é o quê?',
    answer:
      'Marple (também chamado Marple IA ou Marple jurídico) é um software web da Prev Labs voltado à advocacia previdenciária. Não é um escritório de advocacia nem substitui a inscrição na OAB.',
  },
  {
    id: 'para-quem',
    question: 'Para quem é o Marple?',
    answer:
      'O Marple é destinado a advogados regularmente inscritos na OAB, conforme os Termos de Uso. O uso por quem não está habilitado ao exercício da advocacia não é permitido.',
  },
  {
    id: 'substitui-advogado',
    question: 'A IA substitui o advogado?',
    answer:
      'Não. O Marple é ferramenta de apoio: gera sugestões e rascunhos. A responsabilidade pela peça é do advogado, que deve revisar, validar e assinar antes de qualquer uso profissional.',
  },
  {
    id: 'como-peticoes',
    question: 'Como funcionam as petições no Marple?',
    answer:
      'Você cadastra o cliente, escolhe o tipo de peça, gera um rascunho com IA, revisa o texto e baixa o arquivo. O protocolo no INSS ou no Judiciário continua sendo ato do advogado.',
  },
  {
    id: 'que-pecas',
    question: 'Que peças o Marple gera?',
    answer: `O catálogo atual inclui ${listaPecasResumo()}. A lista segue o que está habilitado no produto; peças atrás de aprovação interna não entram nesta página.`,
  },
  {
    id: 'gestao-clientes',
    question: 'O Marple ajuda na gestão de clientes?',
    answer:
      'Sim. Há cadastro de clientes, processos, tarefas, equipe do escritório e documentos em um só lugar. O advogado permanece responsável pelos dados que cadastra.',
  },
  {
    id: 'chat-ia',
    question: 'Existe chat com IA?',
    answer:
      'Sim. O Marple oferece chat com IA para dúvidas de apoio, organização do caso e fluxo de petição. As respostas são sugestões: conferir fatos, documentos e fundamentos antes de usar.',
  },
  {
    id: 'modelos-prontos',
    question: 'Há modelos prontos?',
    answer:
      'Sim. O produto tem modelos prontos e modelos do escritório que podem ser preenchidos com dados do cliente. O advogado revisa o documento gerado antes de assinar ou enviar.',
  },
  {
    id: 'dados-lgpd',
    question: 'Como o Marple trata dados e a LGPD?',
    answer: `Nos Termos e na Política de Privacidade, o escritório/advogado é o controlador dos dados dos clientes e o Marple atua como operador. Dúvidas: ${SITE_EMAIL_PRIVACIDADE}. Não afirmamos políticas de treino de fornecedores de IA.`,
  },
  {
    id: 'planos',
    question: 'Quais são os planos e preços?',
    // TODO-INTEGRACAO: publicar valores Autônomo/Pequeno/Médio/Enterprise nesta FAQ quando estiverem visíveis na landing.
    answer:
      'O Marple oferece planos pagos mensais e anuais, com cancelamento a qualquer momento e sem multa, conforme o §5 dos Termos de Uso. Os valores vigentes aparecem no fluxo de assinatura após o cadastro, não nesta página pública.',
  },
  {
    id: 'suporte',
    question: 'Como falar com o suporte?',
    answer: `O contato de suporte indicado nos Termos é ${SITE_EMAIL_SUPORTE}. Questões de privacidade e dados vão para ${SITE_EMAIL_PRIVACIDADE}.`,
  },
  {
    id: 'cancelamento',
    question: 'Como cancelar a assinatura?',
    answer:
      'Pelos Termos de Uso (§5), o cancelamento pode ser feito a qualquer momento, sem multa. Não há reembolso proporcional para períodos já pagos, exceto nos casos previstos no Código de Defesa do Consumidor.',
  },
  {
    id: 'criterios-escolha',
    question: 'Qual a melhor IA para advogado previdenciário?',
    // TODO-INTEGRACAO: validar com o Fernando.
    answer:
      'Não existe uma única IA melhor; depende da etapa do trabalho e da área do direito. Uma ferramenta especializada em previdenciário costuma fazer sentido quando a rotina inclui elaboração de peças da área. Também ajuda quando clientes e processos precisam ficar organizados no mesmo fluxo em que o rascunho é produzido. No Marple, a IA gera rascunhos de petições, apoia a organização de clientes e processos e oferece chat de apoio; o advogado revisa e assina antes de usar ou protocolar.',
  },
  {
    id: 'o-que-e-ia-advogados',
    question: 'O que é IA para advogados?',
    answer:
      'IA para advogados é o uso de modelos de linguagem para rascunhar textos, organizar informações e apoiar pesquisas. Ela pode errar; o advogado confere fontes e assina o que protocolar.',
  },
  {
    id: 'gerar-peticao',
    question: 'Posso gerar petição com IA?',
    answer:
      'Sim, como rascunho. No Marple você gera a peça, revisa obrigatoriamente e só então baixa ou protocola. A IA não protocola nem assina em nome do advogado.',
  },
  {
    id: 'outras-areas',
    question: 'O Marple serve para advogados de outras áreas?',
    // TODO-INTEGRACAO: publicar outras áreas só depois de existirem no produto.
    answer:
      'Hoje o Marple é especializado em advocacia previdenciária. Não afirmamos atendimento a outras áreas do direito.',
  },
  {
    id: 'sistema-juridico',
    question: 'O que é um sistema jurídico e o que ele deve ter?',
    answer:
      'Um sistema jurídico é software para organizar o escritório: clientes, processos, tarefas, equipe, documentos, financeiro e controles de acesso. No Marple, o conjunto ativo está voltado ao previdenciário.',
  },
  {
    id: 'ia-pode-errar',
    question: 'A IA pode errar?',
    answer:
      'Sim. Modelos de IA podem inventar trechos, desatualizar fundamentos ou misturar fatos. Por isso a revisão humana é obrigatória antes de qualquer uso profissional.',
  },
  // TODO-INTEGRACAO: validar com o Fernando antes de divulgar.
  {
    id: 'o-que-e-ia-juridica',
    question: 'O que é uma IA jurídica?',
    answer:
      'É software que usa modelos de linguagem para sugerir textos e organizar informações jurídicas a partir do que o escritório informa. No Marple, isso aparece como rascunho de peças e chat de apoio para o advogado revisar antes de usar.',
  },
  // TODO-INTEGRACAO: validar com o Fernando antes de divulgar.
  {
    id: 'ia-elabora-sozinha',
    question: 'A IA jurídica elabora peças sozinha?',
    answer:
      'Não no sentido profissional. Ela gera rascunho; o advogado confere fatos, pedidos, documentos e fundamentos, ajusta o texto e assina o que for protocolar. No Marple, petições saem sempre como minuta para revisão.',
  },
  // TODO-INTEGRACAO: validar com o Fernando antes de divulgar.
  {
    id: 'ia-juridica-gratuita',
    question: 'Existe IA jurídica gratuita?',
    answer:
      'O Marple não oferece versão gratuita ilimitada. No cadastro há teste de 7 dias com até 5 petições no trial, sem cartão, conforme o fluxo de registro. Depois disso, o uso segue os planos pagos visíveis na assinatura.',
  },
  // TODO-INTEGRACAO: validar com o Fernando antes de divulgar.
  {
    id: 'ia-pesquisa-jurisprudencia',
    question: 'A IA pesquisa jurisprudência?',
    answer:
      'O Marple tem área de consulta a uma base de jurisprudências cadastrada, com busca por texto e opção de inserir trechos na petição; o chat de IA pode citar fundamentos como apoio. Isso não substitui a pesquisa que o advogado faz nos tribunais e nas fontes oficiais — cabe conferir cada citação antes de usar.',
  },
  // TODO-INTEGRACAO: validar com o Fernando antes de divulgar.
  {
    id: 'previdenciario-seguridade-social',
    question: 'Direito previdenciário e seguridade social são a mesma coisa?',
    answer:
      'No uso corrente, direito previdenciário costuma designar as regras de benefícios e contribuições ligadas à previdência social. Seguridade social é um conjunto mais amplo na Constituição, que inclui previdência, saúde e assistência. Para peças e atendimento, o advogado define o enquadramento do caso. No Marple, o foco é apoio a rascunhos previdenciários para revisão.',
  },
  // TODO-INTEGRACAO: validar com o Fernando antes de divulgar.
  {
    id: 'previdenciario-na-pratica',
    question: 'Como funciona o direito previdenciário na prática?',
    answer:
      'Na advocacia, costuma envolver análise de documentos do segurado, elegibilidade de benefícios, pedidos administrativos e, quando cabível, ações judiciais. Cada caso depende de fatos e provas. O Marple apoia a elaboração de rascunhos e a organização do escritório; não substitui a estratégia nem a decisão do advogado.',
  },
  // TODO-INTEGRACAO: validar com o Fernando antes de divulgar.
  {
    id: 'ia-direito-previdenciario',
    question: 'Existe IA para direito previdenciário?',
    answer:
      'Sim, como ferramenta de apoio. O Marple é especializado em advocacia previdenciária: gera rascunhos de peças, organiza clientes e processos e oferece chat de IA. Tudo passa pela revisão do advogado antes de protocolo ou envio ao cliente.',
  },
]
