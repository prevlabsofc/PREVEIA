/** Itens e resolução de ativo da barra superior Liquid Glass. */

export type TopBarNavId =
  | 'institucional'
  | 'tarefas'
  | 'prazos'
  | 'peticoes'
  | 'marple-ia'

export type TopBarNavItem = {
  id: TopBarNavId
  label: string
  href: string
  /** Atalho Alt+1…5 */
  altKey: string
}

export type PeticoesSubItem = {
  href: string
  label: string
  description: string
}

export const TOP_BAR_NAV: TopBarNavItem[] = [
  { id: 'institucional', label: 'Institucional', href: '/dashboard', altKey: '1' },
  { id: 'tarefas', label: 'Tarefas', href: '/tarefas', altKey: '2' },
  { id: 'prazos', label: 'Prazos', href: '/prazos', altKey: '3' },
  { id: 'peticoes', label: 'Petições', href: '/gerar-peca', altKey: '4' },
  { id: 'marple-ia', label: 'Marple IA', href: '/ia', altKey: '5' },
]

export const PETICOES_SUBMENU: PeticoesSubItem[] = [
  {
    href: '/gerar-peca',
    label: 'Gerar peça',
    description: 'Criar petição com agentes',
  },
  {
    href: '/documentos',
    label: 'Documentos',
    description: 'Peças e arquivos gerados',
  },
  {
    href: '/modelos',
    label: 'Modelos',
    description: 'Biblioteca de modelos',
  },
  {
    href: '/modelos-prontos',
    label: 'Modelos prontos',
    description: 'Modelos oficiais prontos',
  },
  {
    href: '/configuracoes?tab=documentos',
    label: 'Meus modelos de preenchimento',
    description: 'Modelos pessoais de formulário',
  },
]

/** Rotas sob o guarda-chuva PETIÇÕES (item ativo + submenu). */
export function isPeticoesPath(pathname: string): boolean {
  if (
    pathname === '/gerar-peca' ||
    pathname.startsWith('/gerar-peca/') ||
    pathname === '/agentes' ||
    pathname.startsWith('/agentes/') ||
    pathname === '/documentos' ||
    pathname.startsWith('/documentos/') ||
    pathname === '/modelos' ||
    pathname.startsWith('/modelos/') ||
    pathname === '/modelos-prontos' ||
    pathname.startsWith('/modelos-prontos/')
  ) {
    return true
  }
  return false
}

export function resolveTopBarActiveId(pathname: string): TopBarNavId | null {
  if (pathname === '/ia' || pathname.startsWith('/ia/')) return 'marple-ia'
  if (isPeticoesPath(pathname)) return 'peticoes'
  if (pathname === '/prazos' || pathname.startsWith('/prazos/')) return 'prazos'
  if (pathname === '/tarefas' || pathname.startsWith('/tarefas/')) return 'tarefas'
  if (
    pathname === '/dashboard' ||
    pathname === '/institucional' ||
    pathname.startsWith('/institucional/')
  ) {
    return 'institucional'
  }
  return null
}

export function topBarSectionLabel(pathname: string): string {
  const id = resolveTopBarActiveId(pathname)
  if (!id) return 'Menu'
  return TOP_BAR_NAV.find((item) => item.id === id)?.label ?? 'Menu'
}

/** Editor de documento em tela cheia — esconde a barra flutuante. */
export function shouldHideTopBar(pathname: string): boolean {
  return /^\/documentos\/[^/]+/.test(pathname)
}

/** Hrefs que saem da sidebar e passam a viver só na top bar. */
export const TOP_BAR_SIDEBAR_EXCLUDED_HREFS = new Set([
  '/dashboard',
  '/ia',
  '/gerar-peca',
  '/documentos',
  '/tarefas',
  '/prazos',
])
