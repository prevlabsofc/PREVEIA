/**
 * Tour guiado Marple — passos, eventos e helpers de persistência.
 */

export const TUTORIAL_EVENT = 'marple:start-tutorial'
export const TUTORIAL_MINI_EVENT = 'marple:start-mini-tour'

export type MiniTourId =
  | 'ia'
  | 'peticao'
  | 'tarefas'
  | 'chat'
  | 'escritorio'
  | 'clientes'

export type TutorialDemo = 'none' | 'click' | 'type-ia'

export type TutorialStep = {
  id: string
  title: string
  description: string
  /** Seletor CSS do alvo (`[data-tour="…"]`). Ausente = balão centralizado. */
  target?: string
  /** Alvo alternativo no mobile (barra de baixo). */
  targetMobile?: string
  /** Quem pode ver este passo. */
  when?: 'always' | 'equipe-admin' | 'equipe'
  demo?: TutorialDemo
  /** CTA no último passo do tour principal. */
  ctaPrimary?: { label: string; href: string }
  ctaSecondary?: { label: string }
}

export type TourProfile = {
  /** Dono/admin do escritório (vê convites / matriz). */
  isOfficeAdmin: boolean
  /** Faz parte de equipe real (não autônomo solo). */
  temEquipe: boolean
  /** Autônomo / atuo sem sociedade. */
  autonomo: boolean
}

export type TutorialMinisMap = Partial<Record<MiniTourId, boolean>>

/** Tour principal (~9 passos). */
export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'boas-vindas',
    title: 'Boas-vindas',
    description: 'Este é o Marple. Em 1 minuto você vê o essencial.',
  },
  {
    id: 'ia-geral',
    title: 'IA Geral',
    description:
      'Peça qualquer coisa: dúvidas, petições, buscar documentos de um cliente.',
    target: '[data-tour="ia-geral"]',
    targetMobile: '[data-tour="mobile-ia"]',
    demo: 'click',
  },
  {
    id: 'peticao',
    title: 'Gerar petição',
    description:
      'O botão principal e os atalhos de benefício ficam aqui — escolha o modelo e gere.',
    target: '[data-tour="peticao"]',
    targetMobile: '[data-tour="mobile-peticao"]',
    demo: 'click',
  },
  {
    id: 'clientes',
    title: 'Clientes',
    description: 'Cadastre um cliente ou importe uma lista (CSV/XLSX) de uma vez.',
    target: '[data-tour="clientes"]',
    targetMobile: '[data-tour="mobile-clientes"]',
    demo: 'click',
  },
  {
    id: 'modelos',
    title: 'Modelos',
    description:
      'Clone seu próprio modelo. DOCX mantém a cópia fiel do seu texto.',
    target: '[data-tour="modelos"]',
    targetMobile: '[data-tour="mobile-mais"]',
    demo: 'click',
  },
  {
    id: 'tarefas',
    title: 'Tarefas',
    description:
      'Judicial ou Administrativo, com checklist pronto e responsáveis.',
    target: '[data-tour="tarefas"]',
    targetMobile: '[data-tour="mobile-mais"]',
    demo: 'click',
  },
  {
    id: 'chat',
    title: 'Chat Interno',
    description: 'Fale com a equipe: grupos e conversas pessoais no mesmo lugar.',
    target: '[data-tour="chat"]',
    targetMobile: '[data-tour="mobile-mais"]',
    when: 'equipe',
    demo: 'click',
  },
  {
    id: 'escritorio',
    title: 'Escritório',
    description: 'Matriz, filiais e convites para a equipe.',
    target: '[data-tour="escritorio"]',
    targetMobile: '[data-tour="mobile-mais"]',
    when: 'equipe-admin',
    demo: 'click',
  },
  {
    id: 'consumo',
    title: 'Consumo e plano',
    description:
      'Aqui você acompanha o uso do plano. O texto do CTA depende se você já gerou petições.',
    target: '[data-tour="consumo"]',
    targetMobile: '[data-tour="mobile-mais"]',
    ctaPrimary: { label: 'Gerar petição', href: '/agentes' },
    ctaSecondary: { label: 'Explorar sozinho' },
  },
]

/** Mini-tours por área (3–5 passos). */
export const MINI_TOURS: Record<MiniTourId, TutorialStep[]> = {
  ia: [
    {
      id: 'ia-campo',
      title: 'Campo da IA',
      description: 'Digite o que precisa — dúvida, petição ou busca de documentos.',
      target: '[data-tour="ia-input"]',
      demo: 'type-ia',
    },
    {
      id: 'ia-enviar',
      title: 'Enviar',
      description: 'Confirme e a IA responde no fio da conversa.',
      target: '[data-tour="ia-enviar"]',
      demo: 'click',
    },
    {
      id: 'ia-historico',
      title: 'Histórico',
      description: 'Suas conversas ficam salvas para retomar depois.',
      target: '[data-tour="ia-sidebar"]',
      targetMobile: '[data-tour="ia-input"]',
    },
  ],
  peticao: [
    {
      id: 'pet-lista',
      title: 'Modelos de petição',
      description: 'Escolha o benefício ou o modelo personalizado.',
      target: '[data-tour="peticao-lista"]',
    },
    {
      id: 'pet-atalhos',
      title: 'Atalhos',
      description: 'Os benefícios mais usados ficam em destaque.',
      target: '[data-tour="peticao-atalhos"]',
      targetMobile: '[data-tour="peticao-lista"]',
    },
    {
      id: 'pet-gerar',
      title: 'Gerar',
      description: 'Abra o modelo, preencha e gere a peça.',
      target: '[data-tour="peticao-gerar"]',
      demo: 'click',
    },
  ],
  tarefas: [
    {
      id: 'tar-nova',
      title: 'Nova tarefa',
      description: 'Crie tarefas Judicial ou Administrativo.',
      target: '[data-tour="tarefas-nova"]',
      demo: 'click',
    },
    {
      id: 'tar-lista',
      title: 'Quadro',
      description: 'Acompanhe status, checklist e responsáveis.',
      target: '[data-tour="tarefas-quadro"]',
    },
    {
      id: 'tar-filtros',
      title: 'Filtros',
      description: 'Filtre por categoria, responsável ou prazo.',
      target: '[data-tour="tarefas-filtros"]',
      targetMobile: '[data-tour="tarefas-quadro"]',
    },
  ],
  chat: [
    {
      id: 'chat-lista',
      title: 'Conversas',
      description: 'Grupos da equipe e conversas pessoais lado a lado.',
      target: '[data-tour="chat-lista"]',
    },
    {
      id: 'chat-nova',
      title: 'Nova conversa',
      description: 'Inicie um chat ou crie um grupo.',
      target: '[data-tour="chat-nova"]',
      targetMobile: '[data-tour="chat-lista"]',
      demo: 'click',
    },
    {
      id: 'chat-msg',
      title: 'Mensagens',
      description: 'Escreva aqui e acompanhe o histórico do fio.',
      target: '[data-tour="chat-input"]',
      targetMobile: '[data-tour="chat-lista"]',
    },
  ],
  escritorio: [
    {
      id: 'esc-matriz',
      title: 'Matriz e filiais',
      description: 'Organize a estrutura do escritório.',
      target: '[data-tour="escritorio-estrutura"]',
    },
    {
      id: 'esc-convites',
      title: 'Convites',
      description: 'Convide advogados e defina o papel de cada um.',
      target: '[data-tour="escritorio-convites"]',
      targetMobile: '[data-tour="escritorio-estrutura"]',
      demo: 'click',
    },
    {
      id: 'esc-membros',
      title: 'Equipe',
      description: 'Veja quem faz parte e gerencie acessos.',
      target: '[data-tour="escritorio-membros"]',
      targetMobile: '[data-tour="escritorio-estrutura"]',
    },
  ],
  clientes: [
    {
      id: 'cli-novo',
      title: 'Novo cliente',
      description: 'Cadastre um segurado com os dados essenciais.',
      target: '[data-tour="clientes-novo"]',
      demo: 'click',
    },
    {
      id: 'cli-import',
      title: 'Importar lista',
      description: 'Suba CSV ou XLSX e importe vários de uma vez.',
      target: '[data-tour="clientes-importar"]',
      demo: 'click',
    },
    {
      id: 'cli-lista',
      title: 'Carteira',
      description: 'Busque, filtre e abra a ficha de cada cliente.',
      target: '[data-tour="clientes-lista"]',
    },
  ],
}

export function passoVisivel(step: TutorialStep, profile: TourProfile): boolean {
  if (!step.when || step.when === 'always') return true
  if (step.when === 'equipe') {
    return profile.temEquipe && !profile.autonomo
  }
  if (step.when === 'equipe-admin') {
    return profile.isOfficeAdmin && profile.temEquipe && !profile.autonomo
  }
  return true
}

export function filtrarPassos(
  steps: TutorialStep[],
  profile: TourProfile,
): TutorialStep[] {
  return steps.filter((s) => passoVisivel(s, profile))
}

export function pedirTutorialNovamente() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(TUTORIAL_EVENT))
}

export function pedirMiniTour(id: MiniTourId) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(TUTORIAL_MINI_EVENT, { detail: { id } }))
}

export function parseTutorialMinis(raw: unknown): TutorialMinisMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: TutorialMinisMap = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v === true) out[k as MiniTourId] = true
  }
  return out
}

export function tourHrefForStep(step: TutorialStep | undefined): string | null {
  if (!step?.target) return null
  const map: Record<string, string> = {
    '[data-tour="ia-geral"]': '/ia',
    '[data-tour="peticao"]': '/agentes',
    '[data-tour="clientes"]': '/clientes',
    '[data-tour="modelos"]': '/modelos',
    '[data-tour="tarefas"]': '/tarefas',
    '[data-tour="chat"]': '/chat',
    '[data-tour="escritorio"]': '/escritorio',
    '[data-tour="consumo"]': '/assinatura',
  }
  return map[step.target] ?? null
}
