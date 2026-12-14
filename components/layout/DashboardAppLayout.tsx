'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { createClientComponentClient } from '@/lib/supabase/client'
import Link from 'next/link'
import {
  LayoutGrid,
  FileText,
  Users,
  Briefcase,
  CreditCard,
  BookOpen,
  BookTemplate,
  MapPin,
  Search,
  Moon,
  Sun,
  LogOut,
  Settings,
  Scale,
  LifeBuoy,
  Menu,
  X,
  Calculator,
  Clock,
  Mail,
  MessageSquare,
  ShieldCheck,
  Receipt,
  BarChart3,
  Building2,
  CheckSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Wallet,
  Sparkles,
} from 'lucide-react'
import { podeAcessarControladoria } from '@/lib/permissions/controladoria'
import { podeAcessarFinanceiro } from '@/lib/permissions/financeiro'
import { carregarPermissoesUsuario, type CanContext } from '@/lib/permissions/office-roles'
import { SupportChat } from '@/components/SupportChat'
import { ReaceiteTermosModal } from '@/components/lgpd/ReaceiteTermosModal'
import { ChatUnreadBadge } from '@/components/chat/ChatUnreadBadge'
import { NotificationBell } from '@/components/notifications/NotificationBell'
import { useEscapeKey } from '@/lib/use-escape-key'
import { contemTodasPalavras, palavrasBusca } from '@/lib/busca-texto'
import {
  filtrarPorModulos,
  isModuloAtivo,
  moduloIdPorHref,
  normalizarConfig,
  type ModulosAtivos,
} from '@/lib/modulos-escritorio'
import {
  EVENTO_PERSONALIZACAO,
  filtrarPorFuncoes,
  getFuncoesAtivas,
  isFuncaoAtiva,
  chaveFuncaoPorRota,
  MSG_FUNCAO_DESATIVADA,
  type FuncoesAtivasMap,
} from '@/lib/personalizacao'
import { getIsSuperAdmin } from '@/lib/auth/super-admin'
import { AuthProvider } from '@/components/providers/AuthProvider'
import {
  ProfileProvider,
  useProfile,
} from '@/components/providers/ProfileProvider'
import { TourProvider } from '@/components/tutorial/TourProvider'
import { OfficeProvider, useOfficeScopeOptional } from '@/components/providers/OfficeProvider'
import { CadastroIncompletoProvider, useCadastroIncompleto } from '@/components/cadastro/CadastroIncompletoProvider'
import { QueryProvider } from '@/components/providers/QueryProvider'
import { AnalyticsIdentity } from '@/components/providers/AnalyticsIdentity'
import { MobileBottomNav, useMobileNavBadges } from '@/components/layout/MobileBottomNav'
import { SidebarCollapsibleSection } from '@/components/layout/SidebarCollapsibleSection'
import { MembroPerfilProvider } from '@/components/equipe/MembroPerfilProvider'
import { PeticaoGateProvider } from '@/components/peticao/PeticaoGateProvider'
import { AtalhosTecladoModal } from '@/components/layout/AtalhosTecladoModal'
import { VersionUpdateNotice } from '@/components/VersionUpdateNotice'
import { ConsumoSidebar } from '@/components/planos/ConsumoSidebar'
import { AvisoPlano } from '@/components/planos/AvisoPlano'
import { UserAvatarMenu } from '@/components/layout/UserAvatarMenu'
import { LoadingGate } from '@/components/layout/LoadingGate'
import { ContentAreaLoading } from '@/components/layout/ContentAreaLoading'
import { FeedbackProvider } from '@/components/feedback/FeedbackProvider'
import { SidebarBrand, SidebarPoweredBy } from '@/components/layout/SidebarBrand'
import { SobreLogoModal } from '@/components/layout/SobreLogoModal'
import {
  buildCadastroNotice,
  buildLegalNotice,
  cadastroNoticeDismissed,
  dismissCadastroNotice,
  legalNoticePendente,
  marcarLegalNoticeVisto,
  type SystemNotice,
} from '@/lib/system-notices'
import type { SessionLawyer } from '@/lib/perfil/session-lawyer-select'
import {
  dispatchNovaConversaIa,
  hasBlockingOverlay,
  isAtalhosHelpKey,
  isEditableTarget,
  isNovaConversaShortcut,
  isSidebarToggleShortcut,
  shortcutNovaConversaIa,
  shortcutSidebarToggle,
  OPEN_NOTIFICATIONS_EVENT,
} from '@/lib/dashboard-keyboard'
import { atuacaoEscolhidaNestaSessao, temPendenteOnboardingAtuacao } from '@/lib/escritorio'
import {
  applyThemePreference,
  normalizeThemePreference,
  readStoredThemePreference,
  themeMenuLabel,
  THEME_MENU_OPTIONS,
  toggleThemePreference,
  writeStoredThemePreference,
  type ThemePreference,
} from '@/lib/theme-preference'
import { urlFotoPerfil } from '@/lib/selfie/upload'

type Lawyer = SessionLawyer

type DashboardNavItem = {
  href: string
  label: string
  icon: typeof LayoutGrid
}

/** Fonte única de rotas/rótulos da sidebar (também usada no título do header). */
const DASHBOARD_NAV_ITEMS: DashboardNavItem[] = [
  { href: '/dashboard', icon: LayoutGrid, label: 'Início' },
  { href: '/ia', icon: Sparkles, label: 'Marple IA' },
  { href: '/gerar-peca', icon: FileText, label: 'Gerar peça' },
  { href: '/documentos', icon: FileText, label: 'Meus documentos' },
  { href: '/tarefas', icon: CheckSquare, label: 'Tarefas' },
  { href: '/processos', icon: Scale, label: 'Processos' },
  { href: '/prazos', icon: Clock, label: 'Prazos' },
  { href: '/ferramentas', icon: Calculator, label: 'Ferramentas' },
  { href: '/clientes', icon: Users, label: 'Clientes' },
  { href: '/contratos', icon: FileText, label: 'Contrato de Honorários' },
  { href: '/jurisprudencia', icon: BookOpen, label: 'Jurisprudência' },
  { href: '/blog', icon: BookOpen, label: 'Blog Jurídico' },
  { href: '/newsletter', icon: Mail, label: 'Newsletter' },
  { href: '/institucional', icon: Building2, label: 'Institucional' },
  { href: '/escritorio', icon: Building2, label: 'Escritório' },
  { href: '/equipe', icon: Briefcase, label: 'Minha Equipe' },
  { href: '/chat', icon: MessageSquare, label: 'Chat Interno' },
  { href: '/controladoria', icon: BarChart3, label: 'Controladoria' },
  { href: '/financeiro', icon: Wallet, label: 'Financeiro' },
  { href: '/jurisdicao', icon: MapPin, label: 'Jurisdição' },
  { href: '/configuracoes', icon: Settings, label: 'Configurações' },
  { href: '/assinatura', icon: CreditCard, label: 'Meu plano' },
  { href: '/suporte', icon: LifeBuoy, label: 'Suporte' },
  { href: '/admin', icon: ShieldCheck, label: 'Painel Admin' },
]

const DASHBOARD_NAV_BY_HREF: Record<string, DashboardNavItem> = Object.fromEntries(
  DASHBOARD_NAV_ITEMS.map((item) => [item.href, item]),
)

/** Aliases de rota que herdam o rótulo de outro item da sidebar (ex.: Gerar peça). */
const DASHBOARD_NAV_ALIASES: Record<string, string> = {
  '/agentes': '/gerar-peca',
  '/modelos': '/gerar-peca',
  '/modelos-prontos': '/gerar-peca',
}

function navItem(href: string): DashboardNavItem {
  const item = DASHBOARD_NAV_BY_HREF[href]
  if (!item) throw new Error(`Item de nav ausente: ${href}`)
  return item
}

/** Resolve o nome da página atual a partir do pathname (prefixo mais longo). Sem match → null. */
function resolveDashboardPageTitle(pathname: string): string | null {
  const aliasHref = DASHBOARD_NAV_ALIASES[pathname]
  if (aliasHref) return DASHBOARD_NAV_BY_HREF[aliasHref]?.label ?? null

  const sorted = [...DASHBOARD_NAV_ITEMS].sort((a, b) => b.href.length - a.href.length)
  for (const item of sorted) {
    if (item.href === '/dashboard') {
      if (pathname === '/dashboard') return item.label
      continue
    }
    if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
      return item.label
    }
  }
  return null
}

/** Seções estáticas da sidebar — usadas só para expandir o grupo da rota atual. */
const SIDEBAR_SECTION_HREFS: Array<{ key: string; hrefs: string[] }> = [
  {
    key: 'trabalho',
    hrefs: [
      '/dashboard',
      '/ia',
      '/gerar-peca',
      '/documentos',
      '/tarefas',
      '/processos',
      '/prazos',
      '/ferramentas',
    ],
  },
  {
    key: 'clientes',
    hrefs: ['/clientes', '/contratos', '/jurisprudencia', '/blog', '/newsletter'],
  },
  {
    key: 'escritorio',
    hrefs: [
      '/institucional',
      '/escritorio',
      '/equipe',
      '/chat',
      '/controladoria',
      '/financeiro',
      '/jurisdicao',
    ],
  },
  {
    key: 'conta',
    hrefs: ['/configuracoes', '/assinatura', '/suporte', '/admin'],
  },
]

/** Chat interno e Marple IA (inclui /ia/c/[id]) — shell com altura travada p/ scroll interno. */
function isFullHeightAppPath(pathname: string): boolean {
  return (
    pathname === '/chat' ||
    pathname.startsWith('/chat/') ||
    pathname === '/ia' ||
    pathname.startsWith('/ia/')
  )
}

/** Qualquer rota da Marple IA (/ia e /ia/c/...). */
function isIaAppPath(pathname: string): boolean {
  return pathname === '/ia' || pathname.startsWith('/ia/')
}

function isSidebarHrefActive(pathname: string, href: string): boolean {
  if (href === '/gerar-peca') {
    return (
      pathname === '/gerar-peca' ||
      pathname === '/agentes' ||
      pathname === '/modelos' ||
      pathname === '/modelos-prontos'
    )
  }
  if (href === '/escritorio') {
    return pathname === '/escritorio' || pathname.startsWith('/escritorio/')
  }
  if (href === '/dashboard') return pathname === '/dashboard'
  return pathname === href || pathname.startsWith(`${href}/`)
}

/** Chave da seção da sidebar ativa para o pathname (expansão automática). */
function resolveSidebarSectionKey(pathname: string): string | null {
  const aliasHref = DASHBOARD_NAV_ALIASES[pathname]
  const effective = aliasHref || pathname
  for (const section of SIDEBAR_SECTION_HREFS) {
    if (section.hrefs.some((href) => isSidebarHrefActive(effective, href))) {
      return section.key
    }
  }
  return null
}

// Recorta um trecho do conteúdo em torno do termo buscado, para mostrar
// por que um documento apareceu no resultado da busca.
function trechoComTermo(conteudo: string | null | undefined, termo: string) {
  if (!conteudo) return undefined
  const idx = conteudo.toLowerCase().indexOf(termo.toLowerCase())
  if (idx < 0) return undefined
  const inicio = Math.max(0, idx - 35)
  const fim = Math.min(conteudo.length, idx + termo.length + 35)
  return `${inicio > 0 ? '…' : ''}${conteudo.slice(inicio, fim).trim()}${fim < conteudo.length ? '…' : ''}`
}

export default function DashboardAppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <QueryProvider>
        <ProfileProvider>
          <OfficeProvider>
            <CadastroIncompletoProvider>
              <FeedbackProvider>
                <AnalyticsIdentity />
                <DashboardLayoutInner>{children}</DashboardLayoutInner>
              </FeedbackProvider>
            </CadastroIncompletoProvider>
          </OfficeProvider>
        </ProfileProvider>
      </QueryProvider>
    </AuthProvider>
  )
}

function DashboardLayoutInner({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const {
    lawyer,
    loading: profileLoading,
    patchLawyer,
    ready: profileReady,
    error: profileError,
    refreshLawyer,
  } = useProfile()
  const officeScope = useOfficeScopeOptional()
  const { progresso: progressoCadastro } = useCadastroIncompleto()
  const loading = profileLoading || !profileReady
  /** Evita tela preta a cada remount: se já bootou nesta aba, não cobre o shell. */
  const [bootDone, setBootDone] = useState(() => {
    try {
      return sessionStorage.getItem('marple:dash-boot') === '1'
    } catch {
      return false
    }
  })
  const [showSearch, setShowSearch] = useState(false)
  const [showNotif, setShowNotif] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [themePref, setThemePref] = useState<ThemePreference>('system')
  useEffect(() => {
    setThemePref(readStoredThemePreference())
  }, [])
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [isLight, setIsLight] = useState(false)
  const [showSobre, setShowSobre] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const sidebarIaRestoreRef = useRef<boolean | null>(null)
  const sidebarNavRef = useRef<HTMLElement | null>(null)
  const [sidebarSectionsOpen, setSidebarSectionsOpen] = useState<Record<string, boolean>>({
    trabalho: true,
    clientes: true,
    escritorio: true,
    conta: true,
  })
  const [categoriaTop, setCategoriaTop] = useState<string | undefined>()
  const [modulosAtivos, setModulosAtivos] = useState<ModulosAtivos | null>(null)
  const [funcoesEfetivo, setFuncoesEfetivo] = useState<FuncoesAtivasMap | null>(null)
  const [modulosCarregados, setModulosCarregados] = useState(false)
  const [toastModulo, setToastModulo] = useState(false)
  const [showAtalhos, setShowAtalhos] = useState(false)
  const [canContext, setCanContext] = useState<CanContext>(null)
  const [cotaResumo, setCotaResumo] = useState<{
    usado: number
    limite: number
    ilimitado: boolean
  } | null>(null)
  const [systemNotices, setSystemNotices] = useState<SystemNotice[]>([])
  const [supportOpen, setSupportOpen] = useState(false)
  const { tarefasAbertas, chatNaoLidas } = useMobileNavBadges()

  const layoutModalOpen =
    showSearch ||
    showNotif ||
    showSobre ||
    menuOpen ||
    showAtalhos

  useEffect(() => {
    try {
      const saved = localStorage.getItem('marple:sidebar-collapsed')
      if (saved === '1') setSidebarCollapsed(true)
      const sectionsRaw = localStorage.getItem('marple:sidebar-sections')
      if (sectionsRaw) {
        const parsed = JSON.parse(sectionsRaw) as Record<string, boolean>
        if (parsed && typeof parsed === 'object') setSidebarSectionsOpen((s) => ({ ...s, ...parsed }))
      }
    } catch { /* localStorage indisponível */ }
  }, [])

  useEffect(() => {
    if (isIaAppPath(pathname)) {
      setSidebarCollapsed((cur) => {
        if (sidebarIaRestoreRef.current === null) sidebarIaRestoreRef.current = cur
        return true
      })
      return
    }
    if (sidebarIaRestoreRef.current !== null) {
      const restore = sidebarIaRestoreRef.current
      sidebarIaRestoreRef.current = null
      setSidebarCollapsed(restore)
    }
  }, [pathname])

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      if (!isIaAppPath(pathname)) {
        try {
          localStorage.setItem('marple:sidebar-collapsed', next ? '1' : '0')
        } catch { /* ignora */ }
      }
      return next
    })
  }, [pathname])

  const toggleSidebarSection = useCallback((key: string) => {
    setSidebarSectionsOpen((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      try {
        localStorage.setItem('marple:sidebar-sections', JSON.stringify(next))
      } catch { /* ignora */ }
      return next
    })
  }, [])

  const abrirNovaConversaIa = useCallback(() => {
    if (isIaAppPath(pathname)) {
      dispatchNovaConversaIa()
      return
    }
    router.push('/ia?nova=1')
  }, [pathname, router])
  const supabase = createClientComponentClient()
  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const persistThemePreference = useCallback(
    async (pref: ThemePreference) => {
      setThemePref(pref)
      writeStoredThemePreference(pref)
      applyThemePreference(pref)
      // theme_preference NÃO existe em produção até migration —
      // persistir só em localStorage (não atualizar lawyers).
    },
    [],
  )

  useEffect(() => {
    applyThemePreference(themePref)
    if (themePref !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: light)')
    const onChange = () => applyThemePreference('system')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [themePref])

  // Boot leve: perfil vem do ProfileProvider (1×). Onboarding — sem depender de pathname
  // (pathname mudava a cada rota e reexecutava o boot).
  useEffect(() => {
    if (!profileReady) return

    let cancelled = false

    async function boot() {
      // Sem perfil: só redireciona a /login após confirmar que não há sessão válida
      // (evita falso positivo em refresh de token / race de auth).
      if (!lawyer) {
        try {
          const {
            data: { session },
          } = await supabase.auth.getSession()
          if (cancelled) return
          if (session?.user) {
            void refreshLawyer(true)
            setBootDone(true)
            return
          }
          const {
            data: { user: authUser },
          } = await supabase.auth.getUser()
          if (cancelled) return
          if (authUser) {
            void refreshLawyer(true)
            setBootDone(true)
            return
          }
        } catch {
          /* fall through → login */
        }
        if (cancelled) return
        setBootDone(true)
        router.push('/login')
        return
      }

      const fromProfile = normalizeThemePreference(
        lawyer.theme_preference ?? readStoredThemePreference(),
      )
      if (lawyer.theme_preference) {
        setThemePref(fromProfile)
        writeStoredThemePreference(fromProfile)
        applyThemePreference(fromProfile)
      }

      try {
        if (cancelled) return

        // Só Google recém-criado nesta sessão. Convidado (member) e quem já
        // escolheu não voltam para /onboarding. onboarding_done não bloqueia.
        const papel = String(lawyer.office_role || '')
        const convidado = papel === 'member'
        if (
          !convidado &&
          !atuacaoEscolhidaNestaSessao() &&
          (Boolean(lawyer._needs_onboarding_atuacao) || temPendenteOnboardingAtuacao())
        ) {
          router.replace('/onboarding')
          return
        }
      } catch {
        /* best-effort */
      } finally {
        if (!cancelled) {
          setBootDone(true)
          try {
            sessionStorage.setItem('marple:dash-boot', '1')
          } catch {
            /* ignore */
          }
        }
      }
    }

    void boot()
    return () => {
      cancelled = true
    }
  }, [
    profileReady,
    lawyer?.id,
    lawyer?.office_id,
    lawyer?.office_role,
    router,
    supabase,
    refreshLawyer,
  ])

  // Notices do sininho — podem mudar com a rota (no /dashboard o aviso vai no banner).
  useEffect(() => {
    if (!lawyer?.id) {
      setSystemNotices([])
      return
    }
    const notices: SystemNotice[] = []
    const contaCriadaEm =
      (lawyer as { created_at?: string | null } | null)?.created_at ?? null
    if (legalNoticePendente(contaCriadaEm)) notices.push(buildLegalNotice())
    const prog = progressoCadastro
    const avisoNoBanner = pathname === '/dashboard'
    if (
      prog &&
      !prog.completo &&
      !cadastroNoticeDismissed(lawyer.id) &&
      !avisoNoBanner
    ) {
      notices.push(
        buildCadastroNotice(
          prog.pendentes.map((p) => p.label),
          prog.pendentes[0]?.href || '/configuracoes?tab=pessoal',
        ),
      )
    }
    setSystemNotices(notices)
  }, [lawyer?.id, progressoCadastro, pathname])

  useEffect(() => {
    async function loadPerms() {
      if (!lawyer?.id) {
        setCanContext(null)
        return
      }
      try {
        const perms = await carregarPermissoesUsuario(supabase, lawyer.id)
        setCanContext(perms.context)
      } catch {
        setCanContext(null)
      }
    }
    void loadPerms()
  }, [lawyer?.id, lawyer?.office_id])

  useEffect(() => {
    async function loadModulos() {
      if (!lawyer?.id) return
      setModulosCarregados(false)
      const { data: rpcData, error: rpcErr } = await supabase.rpc('modulos_ativos_do_escritorio')
      if (!rpcErr) {
        setModulosAtivos(normalizarConfig(rpcData))
        setModulosCarregados(true)
        return
      }
      // Fallback: módulos do próprio perfil em cache (sem SELECT lawyers extra).
      if (lawyer.modulos_ativos != null) {
        setModulosAtivos(normalizarConfig(lawyer.modulos_ativos))
        setModulosCarregados(true)
        return
      }
      setModulosAtivos(normalizarConfig(null))
      setModulosCarregados(true)
    }
    loadModulos()
    function onAtualizado(e: Event) {
      const detail = (e as CustomEvent).detail
      setModulosAtivos(normalizarConfig(detail) ?? null)
    }
    window.addEventListener('marple:modulos-atualizados', onAtualizado)
    return () => window.removeEventListener('marple:modulos-atualizados', onAtualizado)
  }, [lawyer?.id, lawyer?.office_id])

  useEffect(() => {
    let cancelled = false
    async function loadFuncoes() {
      if (!lawyer?.id) return
      try {
        const r = await getFuncoesAtivas(supabase, {
          userId: lawyer.id,
          officeId: lawyer.office_id,
        })
        if (!cancelled) setFuncoesEfetivo(r.efetivo)
      } catch {
        if (!cancelled) setFuncoesEfetivo(null)
      }
    }
    void loadFuncoes()
    function onPers() {
      void loadFuncoes()
    }
    window.addEventListener(EVENTO_PERSONALIZACAO, onPers)
    window.addEventListener('marple:office-updated', onPers)
    return () => {
      cancelled = true
      window.removeEventListener(EVENTO_PERSONALIZACAO, onPers)
      window.removeEventListener('marple:office-updated', onPers)
    }
  }, [lawyer?.id, lawyer?.office_id, supabase])

  useEffect(() => {
    if (!modulosCarregados || !pathname) return
    const id = moduloIdPorHref(pathname)
    if (!id) return
    if (!isModuloAtivo(modulosAtivos, id)) {
      setToastModulo(true)
      router.replace('/dashboard')
      return
    }
    const chave = chaveFuncaoPorRota(pathname)
    if (chave && !isFuncaoAtiva(funcoesEfetivo, chave)) {
      setToastModulo(true)
      router.replace('/dashboard')
    }
  }, [pathname, modulosAtivos, modulosCarregados, funcoesEfetivo, router])

  useEffect(() => {
    if (!toastModulo) return
    const t = setTimeout(() => setToastModulo(false), 3500)
    return () => clearTimeout(t)
  }, [toastModulo])

  useEffect(() => {
    if (!lawyer?.id) return
    let cancelled = false
    async function carregarCota(force = false) {
      try {
        const { fetchConsumoComLimite, resetConsumoTentativas } = await import(
          '@/lib/planos/consumo-fetch'
        )
        if (force) resetConsumoTentativas('layout')
        const result = await fetchConsumoComLimite('layout', { force })
        if (cancelled || !result?.ok || result.data?.indisponivel) return
        const data = result.data
        setCotaResumo({
          usado: Number(data.usado ?? data.peticoes?.usado) || 0,
          limite: Number(data.limite ?? data.peticoes?.limite) || 0,
          ilimitado: Boolean(data.ilimitado) || data.plan === 'enterprise',
        })
      } catch {
        /* ignore */
      }
    }
    void carregarCota(false)
    function onRefresh() {
      void carregarCota(true)
    }
    window.addEventListener('marple:consumo-refresh', onRefresh)
    return () => {
      cancelled = true
      window.removeEventListener('marple:consumo-refresh', onRefresh)
    }
  }, [lawyer?.id])

  useEffect(() => {
    function onAbrirNotificacoes() { setShowNotif(true) }
    window.addEventListener(OPEN_NOTIFICATIONS_EVENT, onAbrirNotificacoes)
    return () => window.removeEventListener(OPEN_NOTIFICATIONS_EVENT, onAbrirNotificacoes)
  }, [])

  /* Evita abrir páginas (ex.: /equipe) já roladas — main guarda scroll entre rotas. */
  useEffect(() => {
    const main = document.querySelector('.marple-dashboard-main')
    if (main instanceof HTMLElement) main.scrollTop = 0
    if (typeof window !== 'undefined') window.scrollTo(0, 0)
  }, [pathname])

  useEffect(() => {
    if (!supportOpen) return
    const t = window.setTimeout(() => setSupportOpen(false), 400)
    return () => window.clearTimeout(t)
  }, [supportOpen])

  // ESC do Sobre fica no SobreLogoModal (card + Marple)
  useEscapeKey(showAtalhos, () => setShowAtalhos(false))
  useEscapeKey(menuOpen, () => setMenuOpen(false))

  /* Drawer mobile: trava scroll do body e sempre abre no topo do menu */
  useEffect(() => {
    if (typeof document === 'undefined') return
    if (menuOpen) {
      document.body.classList.add('marple-menu-open')
      const nav = sidebarNavRef.current
      if (nav) {
        nav.scrollTop = 0
        requestAnimationFrame(() => {
          nav.scrollTop = 0
        })
      }
    } else {
      document.body.classList.remove('marple-menu-open')
    }
    return () => document.body.classList.remove('marple-menu-open')
  }, [menuOpen])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isEditableTarget(e.target)) return
      if (hasBlockingOverlay(layoutModalOpen)) return

      if (isSidebarToggleShortcut(e)) {
        e.preventDefault()
        toggleSidebarCollapsed()
        return
      }

      if (isNovaConversaShortcut(e)) {
        e.preventDefault()
        e.stopPropagation()
        abrirNovaConversaIa()
        return
      }

      if (isAtalhosHelpKey(e)) {
        e.preventDefault()
        setShowAtalhos(true)
      }
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [layoutModalOpen, toggleSidebarCollapsed, abrirNovaConversaIa])

  // Expande automaticamente o grupo da página atual ao navegar.
  // DEVE ficar antes de qualquer return antecipado (React #310).
  useEffect(() => {
    const activeKey = resolveSidebarSectionKey(pathname)
    if (!activeKey) return
    setSidebarSectionsOpen((prev) => {
      if (prev[activeKey] !== false) return prev
      const next = { ...prev, [activeKey]: true }
      try {
        localStorage.setItem('marple:sidebar-sections', JSON.stringify(next))
      } catch { /* ignora */ }
      return next
    })
  }, [pathname])

  const rotaMap: Record<string, string> = {
    'Documento': '/documentos',
    'Cliente': '/clientes',
    'Jurisprudência': '/jurisprudencia',
  }

  async function doSearch(term: string) {
    setSearchTerm(term)
    if (term.length < 2) {
      setSearchResults([])
      setCategoriaTop(undefined)
      return
    }
    if (!lawyer?.id) return
    // Membros via OfficeProvider — sem SELECT office_members na busca.
    let memberIds = officeScope?.memberIdsOfScope?.length
      ? officeScope.memberIdsOfScope
      : null
    if (!memberIds?.length && officeScope?.loadMemberIdsOfScope) {
      memberIds = await officeScope.loadMemberIdsOfScope()
    }
    if (!memberIds?.length) memberIds = [lawyer.id]
    // SQL usa a 1ª palavra (hífen/acento normalizados); o match completo é client-side.
    const termoSql = (palavrasBusca(term)[0] || term).replace(/%/g, '')
    const [docsTitulo, docsConteudo, clients, juris] = await Promise.all([
      supabase
        .from('documents')
        .select('id, title, agent_type, client_id, client_name')
        .in('lawyer_id', memberIds)
        .ilike('title', `%${termoSql}%`)
        .limit(12),
      // Busca também dentro do texto integral da petição/documento gerado
      // (coluna `content`), não só no título.
      supabase
        .from('documents')
        .select('id, title, agent_type, client_id, client_name, content')
        .in('lawyer_id', memberIds)
        .ilike('content', `%${termoSql}%`)
        .limit(12),
      supabase
        .from('clients')
        .select('id, name, status')
        .eq('lawyer_id', lawyer.id)
        .ilike('name', `%${termoSql}%`)
        .limit(12),
      supabase
        .from('jurisprudencias')
        .select('id, assunto')
        .ilike('assunto', `%${termoSql}%`)
        .limit(12),
    ])

    const docsPorId = new Map<string, {
      id: string
      title?: string | null
      type?: string | null
      client_name?: string | null
      content?: string | null
      encontradoNoTitulo?: boolean
      encontradoNoConteudo?: boolean
    }>()
    for (const d of docsTitulo.data || []) docsPorId.set(d.id, { ...d, encontradoNoTitulo: true })
    for (const d of docsConteudo.data || []) {
      const atual = docsPorId.get(d.id)
      if (atual) docsPorId.set(d.id, { ...atual, content: d.content, encontradoNoConteudo: true })
      else docsPorId.set(d.id, { ...d, encontradoNoConteudo: true })
    }

    const docsFiltrados = Array.from(docsPorId.values()).filter((d) =>
      contemTodasPalavras([d.title, d.client_name], term) ||
      (d.content ? contemTodasPalavras([d.content], term) : false),
    )

    const clientsFiltrados = (clients.data || []).filter((c) =>
      contemTodasPalavras([c.name], term),
    )

    const jurisFiltrados = (juris.data || []).filter((j) =>
      contemTodasPalavras([j.assunto], term),
    )

    const results = [
      ...docsFiltrados
        .slice(0, 5)
        .map((d) => ({
          type: 'Documento',
          label: d.title || d.type || 'Documento',
          href: `/documentos/${encodeURIComponent(d.id)}`,
          clienteNome: d.client_name || undefined,
          trecho:
            !d.encontradoNoTitulo && d.encontradoNoConteudo
              ? trechoComTermo(d.content, term)
              : undefined,
        })),
      ...clientsFiltrados.slice(0, 4).map((c) => ({
        type: 'Cliente',
        label: c.name,
        href: '/clientes',
        arquivado: c.status === 'archived',
      })),
      ...jurisFiltrados.slice(0, 4).map((j) => ({
        type: 'Jurisprudência',
        label: j.assunto,
        href: '/jurisprudencia',
      })),
    ]

    const maisResultados = results.reduce<Record<string, number>>((acc, r) => {
      acc[r.type] = (acc[r.type] || 0) + 1
      return acc
    }, {})

    const top = Object.entries(maisResultados).sort((a, b) => b[1] - a[1])[0]?.[0]
    setCategoriaTop(top)
    setSearchResults(results)
  }

  if (loading || !bootDone) {
    // Cores do tema — nunca fundo preto fixo cobrindo o app inteiro.
    const bootLight =
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('light')
    const bootBg = 'var(--bg-primary)'
    const headerBg = 'var(--bg-secondary)'
    return (
      <div className="flex min-h-[100dvh] flex-col" style={{ background: bootBg }}>
        <div
          className="h-16 flex-shrink-0 border-b"
          style={{ background: headerBg, borderColor: 'var(--border-color)' }}
          aria-hidden
        />
        {profileError ? (
          <LoadingGate
            loading={false}
            error={profileError.message}
            fullScreen={false}
            isLight={bootLight}
            onRetry={() => {
              setBootDone(false)
              try {
                sessionStorage.removeItem('marple:dash-boot')
              } catch {
                /* ignore */
              }
              void refreshLawyer(true)
            }}
          >
            {null}
          </LoadingGate>
        ) : (
          <ContentAreaLoading label="Carregando área de trabalho" />
        )}
      </div>
    )
  }

  const initials =
    lawyer?.name
      ?.split(' ')
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'AD'
  // Painel Admin / /admin / /escolha: SOMENTE lawyers.is_super_admin.
  // NÃO usar office_role owner nem cargo CEO/Dono do escritório.
  const isAdmin = getIsSuperAdmin(lawyer)
  const verControladoria = podeAcessarControladoria(
    lawyer
      ? {
          cargo: (lawyer as { cargo?: string }).cargo,
          role: (lawyer as { role?: string }).role,
          office_role: (lawyer as { office_role?: string }).office_role,
          canContext,
        }
      : null
  )
  const verFinanceiro = podeAcessarFinanceiro(
    lawyer
      ? {
          role: (lawyer as { role?: string }).role,
          office_role: (lawyer as { office_role?: string }).office_role,
          canContext,
        }
      : null
  )

  const temEscritorioOperacional = Boolean(officeScope?.currentOffice?.id)

  const sidebarSections = [
    {
      key: 'trabalho',
      title: 'Trabalho',
      items: filtrarPorFuncoes(
        filtrarPorModulos(
          [
            navItem('/dashboard'),
            navItem('/ia'),
            navItem('/gerar-peca'),
            navItem('/documentos'),
            navItem('/tarefas'),
            navItem('/processos'),
            navItem('/prazos'),
            navItem('/ferramentas'),
          ],
          modulosAtivos,
        ),
        funcoesEfetivo,
      ),
    },
    {
      key: 'clientes',
      title: 'Clientes e documentos',
      items: filtrarPorFuncoes(
        filtrarPorModulos(
          [
            navItem('/clientes'),
            navItem('/contratos'),
            navItem('/jurisprudencia'),
            navItem('/blog'),
            navItem('/newsletter'),
          ],
          modulosAtivos,
        ),
        funcoesEfetivo,
      ),
    },
    {
      key: 'escritorio',
      title: 'Escritório',
      items: filtrarPorFuncoes(
        filtrarPorModulos(
          [
            navItem('/institucional'),
            ...(temEscritorioOperacional ? [navItem('/escritorio')] : []),
            navItem('/equipe'),
            navItem('/chat'),
            ...(verControladoria ? [navItem('/controladoria')] : []),
            ...(verFinanceiro ? [navItem('/financeiro')] : []),
            navItem('/jurisdicao'),
          ],
          modulosAtivos,
        ),
        funcoesEfetivo,
      ),
    },
    {
      key: 'conta',
      title: 'Conta',
      items: [
        ...filtrarPorFuncoes(
          filtrarPorModulos(
            [
              navItem('/configuracoes'),
              navItem('/assinatura'),
              navItem('/suporte'),
            ],
            modulosAtivos,
          ),
          funcoesEfetivo,
        ),
        ...(isAdmin ? [navItem('/admin')] : []),
      ],
    },
  ].filter((section) => section.items.length > 0)

  const pageTitle = resolveDashboardPageTitle(pathname)

  function isSidebarItemActive(href: string) {
    return isSidebarHrefActive(pathname, href)
  }

  const tourAttrPorHref: Record<string, string> = {
    '/dashboard': 'dashboard',
    '/institucional': 'institucional',
    '/ia': 'ia-geral',
    '/gerar-peca': 'peticao',
    '/agentes': 'peticao',
    '/escritorio': 'escritorio',
    '/clientes': 'clientes',
    '/configuracoes': 'ajustes',
    '/tarefas': 'tarefas',
    '/chat': 'chat',
    '/modelos': 'modelos',
    '/documentos': 'documentos',
  }

  const sidebarWidth = sidebarCollapsed ? 72 : 240
  const mainMarginLg = sidebarCollapsed ? 'lg:ml-[5.5rem]' : 'lg:ml-64'

  return (
    <TourProvider
      isLight={isLight}
      lawyer={lawyer}
      loading={loading}
      onLawyerPatch={patchLawyer}
    >
    <PeticaoGateProvider>
    <MembroPerfilProvider>
    <div
      className={[
        'flex min-h-[100dvh] min-w-0 overflow-x-hidden',
        isFullHeightAppPath(pathname) ? 'h-[100dvh] max-h-[100dvh]' : '',
      ].join(' ')}
      style={{ background: isLight ? '#F8F8F8' : '#000' }}
    >
      {/* SIDEBAR — mobile: 100% fora da tela sem borda/sombra; desktop: painel flutuante */}
      <aside
        className={`marple-sidebar fixed z-50 flex flex-col transition-transform duration-300 ease-out ${
          menuOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        } lg:translate-x-0 lg:pointer-events-auto ${
          menuOpen ? '' : 'max-lg:!border-0 max-lg:!shadow-none'
        }`}
        style={{
          width: sidebarWidth,
          background: isLight ? '#FFFFFF' : '#111',
          ['--sidebar-border' as string]: isLight ? '1px solid #EDEDED' : '1px solid #1A1A1A',
        }}
      >
        {/* Logo + fechar (mobile) + toggle collapse (desktop) */}
        <div
          className={`flex-shrink-0 flex min-w-0 ${
            sidebarCollapsed ? 'flex-col items-center gap-2 px-2 py-3' : 'items-start gap-2.5 px-4 py-4'
          }`}
        >
          <SidebarBrand
            collapsed={sidebarCollapsed}
            isLight={isLight}
            lawyerLogoUrl={lawyer?.logo_url}
            onClickLogo={() => setShowSobre(true)}
          />
          <button
            type="button"
            className="lg:hidden flex items-center justify-center w-9 h-9 rounded-xl flex-shrink-0"
            onClick={() => setMenuOpen(false)}
            aria-label="Fechar menu"
            style={{
              color: isLight ? '#666' : '#888',
              background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.04)',
            }}
          >
            <X size={18} />
          </button>
          <button
            type="button"
            className="hidden lg:flex items-center justify-center w-8 h-8 rounded-lg flex-shrink-0 ml-auto relative group"
            onClick={toggleSidebarCollapsed}
            title={
              sidebarCollapsed
                ? `Expandir menu · ${shortcutSidebarToggle()}`
                : `Recolher menu · ${shortcutSidebarToggle()}`
            }
            aria-label={sidebarCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            style={{
              color: isLight ? '#666' : '#888',
              background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.04)',
              marginLeft: sidebarCollapsed ? 0 : 'auto',
            }}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            {sidebarCollapsed && (
              <span className="marple-sidebar-tooltip" role="tooltip">
                Expandir menu
              </span>
            )}
          </button>
        </div>

        {/* Nav sections — scroll interno sempre do topo ao abrir */}
        <nav
          ref={sidebarNavRef}
          className={`marple-sidebar-nav flex-1 min-h-0 overflow-y-auto overscroll-contain ${
            sidebarCollapsed ? 'px-2 pt-1 pb-2' : 'px-3 pt-1 pb-2'
          }`}
        >
          {sidebarSections.map((section, sectionIdx) => {
            const sectionHasActive = section.items.some((item) =>
              isSidebarItemActive(item.href),
            )
            return (
            <SidebarCollapsibleSection
              key={section.key}
              sectionKey={section.key}
              title={section.title}
              sidebarCollapsed={sidebarCollapsed}
              open={sidebarSectionsOpen[section.key] !== false}
              onToggle={() => toggleSidebarSection(section.key)}
              isLight={isLight}
              showDivider={sectionIdx > 0}
              hasActive={sectionHasActive}
            >
              <div className="flex flex-col gap-0.5">
                {section.items.map((item) => {
                  const active = isSidebarItemActive(item.href)
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMenuOpen(false)}
                      title={sidebarCollapsed ? item.label : undefined}
                      aria-label={item.label}
                      data-tour={tourAttrPorHref[item.href]}
                      className={`marple-sidebar-item group relative flex items-center rounded-[var(--radius-md,12px)] text-sm font-medium transition-all duration-200 ${
                        active ? 'marple-sidebar-item--active' : ''
                      } ${
                        sidebarCollapsed ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2.5'
                      }`}
                      style={{
                        background: active
                          ? (isLight ? '#FFF4D6' : 'linear-gradient(to right, rgba(212,175,55,0.12), transparent)')
                          : 'transparent',
                        color: active ? (isLight ? '#B8860B' : '#D4AF37') : (isLight ? '#4F4F4F' : '#666'),
                      }}
                    >
                      <Icon size={17} className="flex-shrink-0" aria-hidden />
                      {!sidebarCollapsed && (
                        <span className="truncate" aria-hidden={false}>
                          {item.label}
                        </span>
                      )}
                      {!sidebarCollapsed && item.href === '/chat' && <ChatUnreadBadge />}
                      {sidebarCollapsed && item.href === '/chat' && (
                        <span className="absolute right-1 top-1">
                          <ChatUnreadBadge />
                        </span>
                      )}
                      {sidebarCollapsed && (
                        <span className="marple-sidebar-tooltip" role="tooltip">
                          {item.label}
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            </SidebarCollapsibleSection>
            )
          })}
        </nav>

        {/* Rodapé fixo: consumo + usuário — não sobrepõe a lista */}
        <div className="flex-shrink-0 flex flex-col">
          <ConsumoSidebar collapsed={sidebarCollapsed} isLight={isLight} />

          <SidebarPoweredBy
            collapsed={sidebarCollapsed}
            isLight={isLight}
            lawyerLogoUrl={lawyer?.logo_url}
          />

          <UserAvatarMenu
            variant="sidebar"
            collapsed={sidebarCollapsed}
            isLight={isLight}
            initials={initials}
            name={lawyer?.name}
            email={lawyer?.email}
            logoUrl={urlFotoPerfil(lawyer?.selfie_url, lawyer?.logo_url)}
            showCadastroDot={Boolean(progressoCadastro && !progressoCadastro.completo)}
            themePref={themePref}
            onThemeChange={(pref) => void persistThemePreference(pref)}
            roleLabel={isAdmin ? 'Administrador' : 'Advogado'}
            onOpenSupport={() => setSupportOpen(true)}
            onSignOut={async () => {
              await supabase.auth.signOut()
              router.push('/login')
            }}
          />
        </div>
      </aside>

      {/* MAIN */}
      <div
        className={[
          'flex-1 flex flex-col min-w-0 min-h-0',
          isFullHeightAppPath(pathname) ? 'h-full overflow-hidden' : '',
          mainMarginLg,
          'transition-[margin] duration-300',
        ].join(' ')}
        style={{
          background: 'var(--bg-primary)',
          ['--marple-sidebar-w' as string]: `${sidebarWidth + 24}px`,
          // Main já tem padding-top do header; PageContainer app usa max-h-full no flex.
          ['--marple-header-offset' as string]: 'calc(5rem + env(safe-area-inset-top, 0px))',
        }}
      >
        {/* TOP NAV fixo + safe-area — sem espaço vazio acima; fundo sólido */}
        <header className="marple-dashboard-header flex items-center gap-2 sm:gap-3 px-3 sm:px-4 md:px-6 h-16 flex-shrink-0">
          <div
            className="flex items-center gap-2 md:gap-3 flex-1 min-w-0 px-2.5 sm:px-3 md:px-5 h-14 rounded-2xl overflow-visible"
            style={{
              background: isLight ? '#FFFFFF' : '#14120C',
              border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.1)',
            }}
          >
            {/* Hambúrguer só entre 768px e 1023px — no celular a barra de baixo substitui o menu */}
            <button
              type="button"
              className="marple-tablet-menu-btn items-center justify-center w-9 h-9 rounded-xl flex-shrink-0"
              onClick={() => setMenuOpen(true)}
              aria-label="Abrir menu"
              style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: isLight ? '#1E1E1E' : '#fff' }}
            >
              <Menu size={18}/>
            </button>
            {/* Logo só na lateral (#18) — topo: título da página + busca / tema / perfil */}
            <div className="flex-1 min-w-0" aria-hidden={pageTitle ? undefined : true}>
              {pageTitle ? (
                <span
                  className="block text-sm font-medium truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {pageTitle}
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-2 ml-auto relative flex-shrink-0">
              {showSearch && (
                <div className="absolute right-0 top-12 w-80 z-50">
                  <input
                    autoFocus
                    value={searchTerm}
                    onChange={(e) => doSearch(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && searchTerm) {
                        const rota = rotaMap[categoriaTop || ''] || '/jurisprudencia'
                        // Só grava filtro de clientes quando a navegação é para /clientes.
                        if (rota.startsWith('/clientes')) {
                          localStorage.setItem('marple_search_clientes', searchTerm)
                        } else if (rota.startsWith('/jurisprudencia')) {
                          localStorage.setItem('marple_search', searchTerm)
                        } else if (rota.startsWith('/documentos')) {
                          localStorage.setItem('marple_search', searchTerm)
                        }
                        router.push(rota)
                        setShowSearch(false)
                        setSearchTerm('')
                        setSearchResults([])
                      }
                    }}
                    placeholder="Buscar documentos, clientes, jurisprudência..."
                    className="input-glass w-full px-4 text-sm"
                    style={{ height: 44 }} spellCheck={true} />
                  {searchResults.length > 0 && (
                    <div
                      className="mt-2 rounded-2xl p-2 max-h-80 overflow-auto"
                      style={{
                        background: isLight ? '#FFFFFF' : '#141410',
                        border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.2)',
                        boxShadow: isLight ? '0 12px 40px rgba(0,0,0,0.12)' : '0 12px 40px rgba(0,0,0,0.6)',
                      }}
                    >
                      {searchResults.map((r, idx) => (
                        <Link
                          key={idx}
                          href={r.href}
                          onClick={() => {
                            if (r.type === 'Cliente' || r.href.startsWith('/clientes')) {
                              localStorage.setItem('marple_search_clientes', searchTerm)
                            } else if (
                              r.type === 'Jurisprudência' ||
                              r.href.startsWith('/jurisprudencia') ||
                              r.href.startsWith('/documentos')
                            ) {
                              localStorage.setItem('marple_search', searchTerm)
                            }
                            setShowSearch(false)
                            setSearchTerm('')
                            setSearchResults([])
                          }}
                          className="flex items-start gap-3 p-2.5 rounded-lg transition-all hover:bg-white/5"
                        >
                          <span
                            className="text-[9px] px-2 py-0.5 rounded-full font-bold flex-shrink-0 mt-0.5"
                            style={{
                              background: r.type === 'Documento' ? 'rgba(96,165,250,0.15)' : 'rgba(212,175,55,0.15)',
                              color: r.type === 'Documento' ? '#60A5FA' : '#D4AF37',
                            }}
                          >
                            {r.type}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs truncate" style={{ color: isLight ? '#1E1E1E' : '#d1d5db' }}>{r.label}</span>
                            {r.clienteNome && (
                              <span className="block text-[10px] truncate" style={{ color: isLight ? '#6B7280' : '#888' }}>
                                Cliente: {r.clienteNome}
                              </span>
                            )}
                            {r.trecho && (
                              <span className="block text-[10px] italic truncate" style={{ color: isLight ? '#9E9E9E' : '#666' }}>
                                &ldquo;{r.trecho}&rdquo;
                              </span>
                            )}
                          </span>
                          {r.arquivado && (
                            <span
                              className="text-[9px] px-1.5 py-0.5 rounded-full font-bold flex-shrink-0 ml-auto mt-0.5"
                              style={{ background: 'rgba(136,136,136,0.2)', color: '#999' }}
                            >
                              Arquivado
                            </span>
                          )}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <button
                aria-label="Buscar"
                onClick={() => {
                  setShowSearch((s) => !s)
                  setShowNotif(false)
                }}
                className="w-9 h-9 rounded-full flex items-center justify-center transition-all hover:bg-white/5"
                style={{ color: isLight ? '#2C2C2C' : '#999' }}
              >
                <Search size={17} />
              </button>

              <button
                type="button"
                aria-label="Alternar tema"
                title={`Tema: ${themeMenuLabel(themePref)}`}
                onClick={() => void persistThemePreference(toggleThemePreference(themePref))}
                className="w-9 h-9 rounded-full flex items-center justify-center transition-all hover:bg-white/5"
                style={{ color: isLight ? '#2C2C2C' : '#999' }}
              >
                {isLight ? <Sun size={17} /> : <Moon size={17} />}
              </button>

              <NotificationBell
                isLight={isLight}
                open={showNotif}
                onOpenChange={setShowNotif}
                onCloseOthers={() => {
                  setShowSearch(false)
                }}
                systemNotices={systemNotices}
                onDismissSystemNotice={(id) => {
                  setSystemNotices((prev) => prev.filter((n) => n.id !== id))
                  if (id.startsWith('system:legal')) marcarLegalNoticeVisto()
                  if (id.startsWith('system:cadastro') && lawyer?.id) {
                    dismissCadastroNotice(lawyer.id)
                  }
                }}
              />

              <UserAvatarMenu
                variant="header"
                isLight={isLight}
                initials={initials}
                name={lawyer?.name}
                email={lawyer?.email}
                logoUrl={urlFotoPerfil(lawyer?.selfie_url, lawyer?.logo_url)}
                showCadastroDot={Boolean(progressoCadastro && !progressoCadastro.completo)}
                themePref={themePref}
                onThemeChange={(pref) => void persistThemePreference(pref)}
                onOpen={() => {
                  setShowNotif(false)
                  setShowSearch(false)
                }}
                onOpenSupport={() => setSupportOpen(true)}
                onSignOut={async () => {
                  await supabase.auth.signOut()
                  router.push('/login')
                }}
              />
            </div>
          </div>
        </header>

        <AvisoPlano isLight={isLight} />

        <main
          className={[
            'marple-dashboard-main flex flex-col flex-1 min-h-0 min-w-0 overflow-x-hidden',
            isFullHeightAppPath(pathname)
              ? 'overflow-y-hidden pb-0'
              : 'overflow-y-auto pb-2',
          ].join(' ')}
          style={{ background: 'var(--bg-primary)' }}
        >
          {children}
        </main>
      </div>
      {menuOpen && (
        <div
          className="marple-tablet-menu-overlay fixed inset-0 z-[65]"
          style={{ background: 'rgba(0,0,0,0.5)' }}
          onClick={() => setMenuOpen(false)}
          aria-hidden
        />
      )}
      <MobileBottomNav
        isLight={isLight}
        modulosAtivos={modulosAtivos}
        verFinanceiro={verFinanceiro}
        tarefasAbertas={tarefasAbertas}
        chatNaoLidas={chatNaoLidas}
        themePreference={themePref}
        onThemeChange={(pref) => void persistThemePreference(pref)}
        onOpenSidebar={() => setMenuOpen(true)}
        onOpenSupport={() => setSupportOpen(true)}
        onSignOut={async () => {
          await supabase.auth.signOut()
          router.push('/login')
        }}
      />
      <SupportChat defaultOpen={supportOpen} />
      <ReaceiteTermosModal />
      <SobreLogoModal
        open={showSobre}
        isLight={isLight}
        onClose={() => setShowSobre(false)}
      />
      {toastModulo && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-[70] px-4 py-3 rounded-xl text-xs font-medium max-w-sm"
          style={{
            background: 'rgba(40,30,10,0.96)',
            border: '1px solid rgba(212,175,55,0.45)',
            color: '#F0D060',
            boxShadow: '0 12px 40px rgba(0,0,0,0.5)',
          }}
        >
          {MSG_FUNCAO_DESATIVADA}.
        </div>
      )}

      <AtalhosTecladoModal open={showAtalhos} isLight={isLight} onClose={() => setShowAtalhos(false)} />
      <VersionUpdateNotice />
    </div>
    </MembroPerfilProvider>
    </PeticaoGateProvider>
    </TourProvider>
  )
}
