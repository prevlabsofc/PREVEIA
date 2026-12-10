export const TUTORIAL_EVENT = 'marple:start-tutorial'

export type TutorialStep = {
  id: string
  title: string
  description: string
  /** Seletor CSS do alvo (`[data-tour="…"]`). Ausente = balão centralizado (boas-vindas). */
  target?: string
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'boas-vindas',
    title: 'Boas-vindas ao Marple',
    description:
      'Este tour rápido mostra os principais pontos da plataforma. Leva menos de um minuto — você pode pular a qualquer momento.',
  },
  {
    id: 'dashboard',
    title: 'Dashboard',
    description:
      'Aqui você acompanha o resumo do escritório: documentos, clientes, equipe e o que precisa de atenção.',
    target: '[data-tour="dashboard"]',
  },
  {
    id: 'institucional',
    title: 'Institucional',
    description:
      'Cadastre seu escritório e equipe. Convide advogados, defina papéis e mantenha a operação alinhada.',
    target: '[data-tour="institucional"]',
  },
  {
    id: 'ia-geral',
    title: 'IA Geral',
    description:
      'Tire dúvidas jurídicas e gere petições pelo chat com a IA consultora do Marple.',
    target: '[data-tour="ia-geral"]',
  },
  {
    id: 'peticao',
    title: 'Petição',
    description:
      'Gere petições pelos modelos e agentes especializados — com revisão humana no final.',
    target: '[data-tour="peticao"]',
  },
  {
    id: 'clientes',
    title: 'Clientes',
    description:
      'Cadastre clientes e o sistema preenche dados e fluxos automaticamente para você.',
    target: '[data-tour="clientes"]',
  },
  {
    id: 'ajustes',
    title: 'Ajustes',
    description:
      'Complete seus dados pessoais, OABs e assinatura digital para usar a plataforma com segurança.',
    target: '[data-tour="ajustes"]',
  },
]

export function pedirTutorialNovamente() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(TUTORIAL_EVENT))
}
