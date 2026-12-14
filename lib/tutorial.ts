/**
 * Tour guiado Marple — passos, eventos e helpers de persistência.
 */

export const TUTORIAL_EVENT = 'marple:start-tutorial'
export const TUTORIAL_MINI_EVENT = 'marple:start-mini-tour'
/** Abre um guia pontual pelo chat (“Mostrar na tela”), sem alterar o tutorial de 1º uso. */
export const TUTORIAL_GUIA_EVENT = 'marple:start-guia'

export type MiniTourId =
  | 'ia'
  | 'peticao'
  | 'tarefas'
  | 'chat'
  | 'escritorio'
  | 'clientes'

/** Guias acionáveis pelo chat (`mostrar_como` → “Mostrar na tela”). */
export type GuiaChatId =
  | 'convidar_equipe'
  | 'gerar_peticao'
  | 'cadastrar_cliente'
  | 'criar_tarefa'
  | 'ver_consumo'
  | 'colocar_logo'
  | 'armazenamento'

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
    title: 'Marple IA',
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

/** Reabre o tutorial do chat IA (menu de ajuda). */
export function pedirTutorialChat() {
  pedirMiniTour('ia')
}

export type GuiaChatDef = {
  id: GuiaChatId
  titulo: string
  /** Passos curtos para a resposta do chat. */
  passosChat: string[]
  /** Passos do spotlight (mesma UI de seta/destaque do GuidedTour). */
  steps: TutorialStep[]
}

/** Guias do chat — reutilizam alvos `data-tour` e a seta do tour existente. */
export const CHAT_GUIAS: Record<GuiaChatId, GuiaChatDef> = {
  convidar_equipe: {
    id: 'convidar_equipe',
    titulo: 'Convidar equipe',
    passosChat: [
      'Abra Escritório na barra lateral.',
      'Em Convites, informe o e-mail e o cargo.',
      'Envie o convite — o colega aceita pelo link.',
    ],
    steps: MINI_TOURS.escritorio,
  },
  gerar_peticao: {
    id: 'gerar_peticao',
    titulo: 'Gerar petição',
    passosChat: [
      'Abra Petições (ou Gerar petição).',
      'Escolha o benefício/modelo.',
      'Preencha os dados e toque em Gerar.',
    ],
    steps: MINI_TOURS.peticao,
  },
  cadastrar_cliente: {
    id: 'cadastrar_cliente',
    titulo: 'Cadastrar cliente',
    passosChat: [
      'Abra Clientes.',
      'Toque em Novo cliente (ou Importe uma lista).',
      'Salve os dados essenciais do segurado.',
    ],
    steps: MINI_TOURS.clientes,
  },
  criar_tarefa: {
    id: 'criar_tarefa',
    titulo: 'Criar tarefa',
    passosChat: [
      'Abra Tarefas.',
      'Toque em Nova tarefa e escolha Judicial ou Administrativo.',
      'Defina responsáveis — o checklist pronto já vem preenchido.',
    ],
    steps: MINI_TOURS.tarefas,
  },
  ver_consumo: {
    id: 'ver_consumo',
    titulo: 'Ver consumo / Meu plano',
    passosChat: [
      'Na barra, abra Consumo / Meu plano (ou Planos & Preços).',
      'Veja petições, mensagens e armazenamento do mês.',
      'Se precisar, escolha um plano ou pacote extra.',
    ],
    steps: [
      {
        id: 'guia-consumo',
        title: 'Consumo e plano',
        description:
          'Aqui você acompanha o uso do plano (petições, mensagens, armazenamento).',
        target: '[data-tour="consumo"]',
        targetMobile: '[data-tour="mobile-mais"]',
      },
    ],
  },
  colocar_logo: {
    id: 'colocar_logo',
    titulo: 'Colocar a logo',
    passosChat: [
      'Abra Configurações.',
      'Autônomo: aba Profissional → logo. Com equipe: aba Escritório → logo.',
      'Opcional: escolha se a logo fica à esquerda ou centralizada nos documentos.',
    ],
    steps: [
      {
        id: 'guia-logo',
        title: 'Logo do escritório',
        description:
          'Em Configurações, envie a logo (Profissional se for autônomo, Escritório se tiver equipe). Ela aparece nas petições e contratos.',
        target: '[data-tour="config-logo"]',
      },
    ],
  },
  armazenamento: {
    id: 'armazenamento',
    titulo: 'Armazenamento',
    passosChat: [
      'Abra Configurações → Armazenamento (ou Meu plano).',
      'Veja o espaço usado, a lixeira e os limites do plano.',
      'Se precisar de mais espaço, contrate um pacote em Planos.',
    ],
    steps: [
      {
        id: 'guia-armazenamento',
        title: 'Armazenamento',
        description:
          'Em Configurações → Armazenamento você vê o espaço usado, a lixeira (30 dias) e os limites do plano.',
        target: '[data-tour="config-armazenamento"]',
      },
    ],
  },
}

export function isGuiaChatId(v: unknown): v is GuiaChatId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(CHAT_GUIAS, v)
}

/**
 * Abre um guia pontual com a mesma seta/destaque do tour.
 * Usado pelo chat (“Mostrar na tela”) — não altera o tutorial de primeiro uso.
 */
export function abrirGuia(id: GuiaChatId | string) {
  if (typeof window === 'undefined') return
  if (!isGuiaChatId(id)) return
  const guia = CHAT_GUIAS[id]
  window.dispatchEvent(
    new CustomEvent(TUTORIAL_GUIA_EVENT, {
      detail: { id: guia.id, steps: guia.steps },
    }),
  )
}

/** Alias em inglês. */
export const openGuide = abrirGuia

export function parseTutorialMinis(raw: unknown): TutorialMinisMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: TutorialMinisMap = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v === true) out[k as MiniTourId] = true
  }
  return out
}

const MINIS_LS_PREFIX = 'marple:tutorial_minis:'
const MAIN_DONE_LS_PREFIX = 'marple:tutorial_concluido:'

function minisLocalKey(lawyerId: string) {
  return `${MINIS_LS_PREFIX}${lawyerId}`
}

function mainDoneLocalKey(lawyerId: string) {
  return `${MAIN_DONE_LS_PREFIX}${lawyerId}`
}

/** Lê mini-tours dispensados no localStorage (por usuário). */
export function readMinisLocal(lawyerId: string): TutorialMinisMap {
  try {
    const raw = localStorage.getItem(minisLocalKey(lawyerId))
    if (!raw) return {}
    return parseTutorialMinis(JSON.parse(raw) as unknown)
  } catch {
    return {}
  }
}

/** Persiste mini-tour dispensado (Pular / concluir) no localStorage. */
export function writeMiniLocal(lawyerId: string, id: MiniTourId, seen = true) {
  try {
    const cur = readMinisLocal(lawyerId)
    const next = { ...cur, [id]: seen }
    if (!seen) delete next[id]
    localStorage.setItem(minisLocalKey(lawyerId), JSON.stringify(next))
  } catch {
    /* localStorage indisponível */
  }
}

export function mergeMinisWithLocal(
  lawyerId: string,
  fromProfile: TutorialMinisMap,
): TutorialMinisMap {
  const local = readMinisLocal(lawyerId)
  const out: TutorialMinisMap = { ...fromProfile }
  for (const [k, v] of Object.entries(local)) {
    if (v === true) out[k as MiniTourId] = true
  }
  return out
}

export function readMainTutorialDoneLocal(lawyerId: string): boolean {
  try {
    return localStorage.getItem(mainDoneLocalKey(lawyerId)) === '1'
  } catch {
    return false
  }
}

export function writeMainTutorialDoneLocal(lawyerId: string, done = true) {
  try {
    if (done) localStorage.setItem(mainDoneLocalKey(lawyerId), '1')
    else localStorage.removeItem(mainDoneLocalKey(lawyerId))
  } catch {
    /* localStorage indisponível */
  }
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
    '[data-tour="config-logo"]': '/configuracoes',
    '[data-tour="config-armazenamento"]': '/configuracoes?tab=armazenamento',
    '[data-tour="peticao-lista"]': '/agentes',
    '[data-tour="peticao-atalhos"]': '/agentes',
    '[data-tour="peticao-gerar"]': '/agentes',
    '[data-tour="tarefas-nova"]': '/tarefas',
    '[data-tour="tarefas-quadro"]': '/tarefas',
    '[data-tour="tarefas-filtros"]': '/tarefas',
    '[data-tour="clientes-novo"]': '/clientes',
    '[data-tour="clientes-importar"]': '/clientes',
    '[data-tour="clientes-lista"]': '/clientes',
    '[data-tour="escritorio-estrutura"]': '/escritorio',
    '[data-tour="escritorio-convites"]': '/escritorio',
    '[data-tour="escritorio-membros"]': '/escritorio',
  }
  return map[step.target] ?? null
}
