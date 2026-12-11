'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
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
  Sparkles,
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
} from 'lucide-react'
import { podeAcessarControladoria } from '@/lib/permissions/controladoria'
import { podeAcessarFinanceiro } from '@/lib/permissions/financeiro'
import { carregarPermissoesUsuario, type CanContext } from '@/lib/permissions/office-roles'
import { carregarMembrosEscritorio } from '@/lib/equipe'
import { SupportChat } from '@/components/SupportChat'
import { ChatUnreadBadge } from '@/components/chat/ChatUnreadBadge'
import { NotificationBell } from '@/components/notifications/NotificationBell'
import { useEscapeKey } from '@/lib/use-escape-key'
import {
  filtrarPorModulos,
  isModuloAtivo,
  moduloIdPorHref,
  normalizarConfig,
  type ModulosAtivos,
} from '@/lib/modulos-escritorio'
import { ensureLawyerProfileForOAuth } from '@/lib/auth/google-oauth'
import { getIsSuperAdmin } from '@/lib/auth/super-admin'
import { GuidedTour } from '@/components/tutorial/GuidedTour'
import { TUTORIAL_EVENT } from '@/lib/tutorial'
import { OfficeProvider } from '@/components/office/OfficeProvider'
import { OfficeSelector } from '@/components/office/OfficeSelector'
import { TopNavLinks } from '@/components/layout/TopNavLinks'
import { MobileBottomNav, useMobileNavBadges } from '@/components/layout/MobileBottomNav'
import { MembroPerfilProvider } from '@/components/equipe/MembroPerfilProvider'
import { PeticaoGateProvider } from '@/components/peticao/PeticaoGateProvider'
import { AtalhosTecladoModal } from '@/components/layout/AtalhosTecladoModal'
import { ConsumoSidebar } from '@/components/planos/ConsumoSidebar'
import { calcularProgressoCadastro, type ProgressoCadastro } from '@/lib/cadastro-progresso'
import {
  buildCadastroNotice,
  buildLegalNotice,
  cadastroNoticeDismissed,
  dismissCadastroNotice,
  legalNoticePendente,
  marcarLegalNoticeVisto,
  type SystemNotice,
} from '@/lib/system-notices'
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

interface Lawyer {
  id: string
  name: string
  email: string
  oab_number: string
  oab_uf: string
  plan: string
  role: string
  is_super_admin?: boolean | null
  trial_expires_at: string
  docs_limit: number
  docs_trial_used: number
  logo_url?: string
  office_id?: string | null
  office_role?: string | null
  cargo?: string | null
  tutorial_concluido?: boolean | null
  theme_preference?: string | null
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

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [lawyer, setLawyer] = useState<Lawyer | null>(null)
  const [loading, setLoading] = useState(true)
  const [showSearch, setShowSearch] = useState(false)
  const [showNotif, setShowNotif] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [themePref, setThemePref] = useState<ThemePreference>('system')
  useEffect(() => {
    setThemePref(readStoredThemePreference())
  }, [])
  const [showProfile, setShowProfile] = useState(false)
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [isLight, setIsLight] = useState(false)
  const [showSobre, setShowSobre] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const sidebarNavRef = useRef<HTMLElement | null>(null)
  const [categoriaTop, setCategoriaTop] = useState<string | undefined>()
  const [modulosAtivos, setModulosAtivos] = useState<ModulosAtivos | null>(null)
  const [modulosCarregados, setModulosCarregados] = useState(false)
  const [toastModulo, setToastModulo] = useState(false)
  const [tourOpen, setTourOpen] = useState(false)
  const [tourChecked, setTourChecked] = useState(false)
  const [showAtalhos, setShowAtalhos] = useState(false)
  const [canContext, setCanContext] = useState<CanContext>(null)
  const [cotaResumo, setCotaResumo] = useState<{
    usado: number
    limite: number
    ilimitado: boolean
  } | null>(null)
  const [progressoCadastro, setProgressoCadastro] = useState<ProgressoCadastro | null>(null)
  const [systemNotices, setSystemNotices] = useState<SystemNotice[]>([])
  const [supportOpen, setSupportOpen] = useState(false)
  const { tarefasAbertas, chatNaoLidas } = useMobileNavBadges()

  const layoutModalOpen =
    showSearch ||
    showProfile ||
    showNotif ||
    showSobre ||
    menuOpen ||
    tourOpen ||
    showAtalhos

  useEffect(() => {
    try {
      const saved = localStorage.getItem('marple:sidebar-collapsed')
      if (saved === '1') setSidebarCollapsed(true)
    } catch { /* localStorage indisponível */ }
  }, [])

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem('marple:sidebar-collapsed', next ? '1' : '0')
      } catch { /* ignora */ }
      return next
    })
  }, [])

  const abrirNovaConversaIa = useCallback(() => {
    if (pathname === '/ia') {
      dispatchNovaConversaIa()
      return
    }
    router.push('/ia?nova=1')
  }, [pathname, router])
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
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
      const lawyerId = lawyer?.id
      if (!lawyerId) return
      try {
        await supabase.from('lawyers').update({ theme_preference: pref }).eq('id', lawyerId)
      } catch {
        /* coluna pode ainda não existir no ambiente */
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- supabase client estável
    [lawyer?.id],
  )

  useEffect(() => {
    applyThemePreference(themePref)
    if (themePref !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: light)')
    const onChange = () => applyThemePreference('system')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [themePref])

  useEffect(() => {
    async function init() {
      // Após OAuth Google, o cliente troca o ?code= pela sessão (PKCE).
      const { data: { session } } = await supabase.auth.getSession()
      let user = session?.user ?? null
      if (!user) {
        const { data: { user: u } } = await supabase.auth.getUser()
        user = u
      }
      if (!user) { router.push('/login'); return }

      const { lawyer } = await ensureLawyerProfileForOAuth(supabase, user)
      if (!lawyer) { router.push('/login'); return }

      // Sincroniza email confirmado (auth) → tabela lawyers após troca de email
      if (user.email && user.email !== lawyer.email) {
        await supabase.from('lawyers').update({ email: user.email }).eq('id', user.id)
        lawyer.email = user.email
      }

      // super_admin pode usar /dashboard normalmente; /admin e /escolha ficam separados
      setLawyer(lawyer as Lawyer)

      const fromProfile = normalizeThemePreference(
        (lawyer as Lawyer).theme_preference ?? readStoredThemePreference(),
      )
      // Perfil vence se tiver valor; senão mantém localStorage / system
      if ((lawyer as Lawyer).theme_preference) {
        setThemePref(fromProfile)
        writeStoredThemePreference(fromProfile)
        applyThemePreference(fromProfile)
      }

      try {
        let office: Record<string, unknown> | null = null
        const officeId = (lawyer as Lawyer).office_id
        if (officeId) {
          const { data: of } = await supabase.from('offices').select('*').eq('id', officeId).maybeSingle()
          office = (of as Record<string, unknown>) || null
        }
        const { data: oabs } = await supabase
          .from('lawyer_oabs')
          .select('numero, uf, is_principal, tipo')
          .eq('lawyer_id', user.id)
        const prog = calcularProgressoCadastro({
          lawyer: lawyer as Record<string, unknown>,
          office,
          oabs: oabs || [],
        })
        setProgressoCadastro(prog)

        const notices: SystemNotice[] = []
        if (legalNoticePendente()) notices.push(buildLegalNotice())
        if (!prog.completo && !cadastroNoticeDismissed(user.id)) {
          notices.push(
            buildCadastroNotice(
              prog.pendentes.map((p) => p.label),
              prog.pendentes[0]?.href || '/configuracoes?tab=pessoal',
            ),
          )
        }
        setSystemNotices(notices)
      } catch {
        /* avisos de sistema são best-effort */
      }

      setLoading(false)
    }

    init()

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        const { lawyer } = await ensureLawyerProfileForOAuth(supabase, session.user)
        if (lawyer) {
          if (session.user.email && session.user.email !== lawyer.email) {
            await supabase.from('lawyers').update({ email: session.user.email }).eq('id', session.user.id)
            lawyer.email = session.user.email
          }
          setLawyer(lawyer as Lawyer)
          setLoading(false)
        }
      }
      if (event === 'SIGNED_OUT') {
        router.push('/login')
      }
    })

    return () => subscription.unsubscribe()
  }, [])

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
      let targetId = lawyer.id
      if (lawyer.office_id) {
        const { data: owner } = await supabase
          .from('lawyers')
          .select('id')
          .eq('office_id', lawyer.office_id)
          .eq('office_role', 'owner')
          .maybeSingle()
        if (owner?.id) targetId = owner.id
        else targetId = lawyer.office_id
      }
      const { data } = await supabase
        .from('lawyers')
        .select('modulos_ativos')
        .eq('id', targetId)
        .maybeSingle()
      setModulosAtivos(normalizarConfig(data?.modulos_ativos ?? null))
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
    if (!modulosCarregados || !pathname) return
    const id = moduloIdPorHref(pathname)
    if (!id) return
    if (!isModuloAtivo(modulosAtivos, id)) {
      setToastModulo(true)
      router.replace('/dashboard')
    }
  }, [pathname, modulosAtivos, modulosCarregados])

  useEffect(() => {
    if (!toastModulo) return
    const t = setTimeout(() => setToastModulo(false), 3500)
    return () => clearTimeout(t)
  }, [toastModulo])

  useEffect(() => {
    if (!lawyer?.id) return
    let cancelled = false
    void (async () => {
      try {
        const res = await fetch('/api/consumo')
        if (!res.ok || cancelled) return
        const data = await res.json()
        if (cancelled) return
        setCotaResumo({
          usado: Number(data.usado ?? data.peticoes?.usado) || 0,
          limite: Number(data.limite ?? data.peticoes?.limite) || 0,
          ilimitado: Boolean(data.ilimitado) || data.plan === 'enterprise',
        })
      } catch {
        /* ignore */
      }
    })()
    function onRefresh() {
      void fetch('/api/consumo')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data) return
          setCotaResumo({
            usado: Number(data.usado ?? data.peticoes?.usado) || 0,
            limite: Number(data.limite ?? data.peticoes?.limite) || 0,
            ilimitado: Boolean(data.ilimitado) || data.plan === 'enterprise',
          })
        })
        .catch(() => {})
    }
    window.addEventListener('marple:consumo-refresh', onRefresh)
    return () => {
      cancelled = true
      window.removeEventListener('marple:consumo-refresh', onRefresh)
    }
  }, [lawyer?.id])

  // Tour guiado: inicia no primeiro acesso (tutorial_concluido = false)
  useEffect(() => {
    if (!lawyer?.id || loading || tourChecked) return
    setTourChecked(true)
    if (lawyer.tutorial_concluido === true) return
    const t = window.setTimeout(() => setTourOpen(true), 600)
    return () => window.clearTimeout(t)
  }, [lawyer?.id, lawyer?.tutorial_concluido, loading, tourChecked])

  useEffect(() => {
    function onReplay() {
      setTourOpen(true)
    }
    window.addEventListener(TUTORIAL_EVENT, onReplay)
    return () => window.removeEventListener(TUTORIAL_EVENT, onReplay)
  }, [])

  useEffect(() => {
    function onAbrirNotificacoes() { setShowNotif(true) }
    window.addEventListener(OPEN_NOTIFICATIONS_EVENT, onAbrirNotificacoes)
    return () => window.removeEventListener(OPEN_NOTIFICATIONS_EVENT, onAbrirNotificacoes)
  }, [])

  useEffect(() => {
    if (!supportOpen) return
    const t = window.setTimeout(() => setSupportOpen(false), 400)
    return () => window.clearTimeout(t)
  }, [supportOpen])

  async function concluirTutorial() {
    setTourOpen(false)
    if (!lawyer?.id) return
    setLawyer((prev) => (prev ? { ...prev, tutorial_concluido: true } : prev))
    const { error } = await supabase
      .from('lawyers')
      .update({ tutorial_concluido: true })
      .eq('id', lawyer.id)
    if (error) {
      console.warn('Falha ao salvar tutorial_concluido:', error.message)
    }
  }

  useEscapeKey(showSobre, () => setShowSobre(false))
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
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return
    // Mesmo escopo de escritório usado em /documentos: busca também os
    // documentos dos colegas do mesmo escritório, nunca de outros escritórios.
    const membros = await carregarMembrosEscritorio(supabase, user.id)
    const memberIds = membros.map((m) => m.id)
    const [docsTitulo, docsConteudo, clients, juris] = await Promise.all([
      supabase
        .from('documents')
        .select('id, title, agent_type, client_id, client_name')
        .in('lawyer_id', memberIds)
        .ilike('title', `%${term}%`)
        .limit(4),
      // Busca também dentro do texto integral da petição/documento gerado
      // (coluna `content`), não só no título.
      supabase
        .from('documents')
        .select('id, title, agent_type, client_id, client_name, content')
        .in('lawyer_id', memberIds)
        .ilike('content', `%${term}%`)
        .limit(4),
      supabase
        .from('clients')
        .select('id, name, status')
        .eq('lawyer_id', user.id)
        .ilike('name', `%${term}%`)
        .limit(4),
      supabase
        .from('jurisprudencias')
        .select('id, assunto')
        .ilike('assunto', `%${term}%`)
        .limit(4),
    ])

    const docsPorId = new Map<string, any>()
    for (const d of docsTitulo.data || []) docsPorId.set(d.id, { ...d, encontradoNoTitulo: true })
    for (const d of docsConteudo.data || []) {
      const atual = docsPorId.get(d.id)
      if (atual) docsPorId.set(d.id, { ...atual, content: d.content, encontradoNoConteudo: true })
      else docsPorId.set(d.id, { ...d, encontradoNoConteudo: true })
    }

    const results = [
      ...Array.from(docsPorId.values())
        .slice(0, 5)
        .map((d: any) => ({
          type: 'Documento',
          label: d.title || d.type || 'Documento',
          href: d.client_id ? `/clientes/${d.client_id}` : '/documentos',
          clienteNome: d.client_name || undefined,
          trecho:
            !d.encontradoNoTitulo && d.encontradoNoConteudo
              ? trechoComTermo(d.content, term)
              : undefined,
        })),
      ...(clients.data || []).map((c: any) => ({
        type: 'Cliente',
        label: c.name,
        href: '/clientes',
        arquivado: c.status === 'archived',
      })),
      ...(juris.data || []).map((j: any) => ({
        type: 'Jurisprudência',
        label: j.assunto,
        href: '/jurisprudencia',
      })),
    ]

    const maisResultados = results.reduce((acc: any, r: any) => {
      acc[r.type] = (acc[r.type] || 0) + 1
      return acc
    }, {} as Record<string, number>)

    const top = Object.entries(maisResultados).sort((a: any, b: any) => b[1] - a[1])[0]?.[0] as string | undefined
    setCategoriaTop(top)
    setSearchResults(results)
  }

  if (loading)
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ background: '#0A0A0A' }}
      >
        <div
          className="w-8 h-8 rounded-full border-2 animate-spin"
          style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
        />
      </div>
    )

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

  const sidebarSections = [
    {
      title: 'PRINCIPAL',
      items: filtrarPorModulos(
        [
          { href: '/dashboard', icon: LayoutGrid, label: 'Início' },
          { href: '/institucional', icon: Building2, label: 'Institucional' },
          { href: '/documentos', icon: FileText, label: 'Documentos' },
          { href: '/clientes', icon: Users, label: 'Clientes' },
          { href: '/modelos', icon: BookTemplate, label: 'Modelos' },
        ],
        modulosAtivos
      ),
    },
    {
      title: 'GESTÃO',
      items: filtrarPorModulos(
        [
          { href: '/equipe', icon: Briefcase, label: 'Minha Equipe' },
          { href: '/tarefas', icon: CheckSquare, label: 'Tarefas' },
          { href: '/chat', icon: MessageSquare, label: 'Chat Interno' },
          ...(verControladoria
            ? [{ href: '/controladoria', icon: BarChart3, label: 'Controladoria' }]
            : []),
          ...(verFinanceiro
            ? [{ href: '/financeiro', icon: Wallet, label: 'Financeiro' }]
            : []),
        ],
        modulosAtivos
      ),
    },
    {
      title: 'SISTEMA',
      items: [
        ...filtrarPorModulos(
          [
            { href: '/agentes', icon: Sparkles, label: 'Petição' },
            { href: '/ferramentas', icon: Calculator, label: 'Ferramentas' },
            { href: '/processos', icon: Scale, label: 'Processos' },
            { href: '/contratos', icon: FileText, label: 'Contratos' },
            { href: '/prazos', icon: Clock, label: 'Prazos' },
            { href: '/assinatura', icon: CreditCard, label: 'Planos & Preços' },
            { href: '/jurisprudencia', icon: BookOpen, label: 'Jurisprudência' },
            { href: '/blog', icon: BookOpen, label: 'Blog Jurídico' },
            { href: '/newsletter', icon: Mail, label: 'Newsletter' },
            { href: '/jurisdicao', icon: MapPin, label: 'Jurisdição' },
            { href: '/configuracoes', icon: Settings, label: 'Configurações' },
            { href: '/suporte', icon: LifeBuoy, label: 'Suporte' },
          ],
          modulosAtivos
        ),
        ...(isAdmin
          ? [{ href: '/admin', icon: ShieldCheck, label: 'Painel Admin' }]
          : []),
      ],
    },
  ].filter((section) => section.items.length > 0)

  const topNav = filtrarPorModulos(
    [
      { href: '/dashboard', label: 'Dashboard', tour: 'dashboard' },
      { href: '/institucional', label: 'Institucional', tour: 'institucional' },
      { href: '/ia', label: 'IA Geral', tour: 'ia-geral' },
      { href: '/agentes', label: 'Petição', tour: 'peticao' },
      { href: '/clientes', label: 'Clientes', tour: 'clientes' },
      { href: '/configuracoes', label: 'Ajustes', tour: 'ajustes' },
    ],
    modulosAtivos
  )

  const sidebarWidth = sidebarCollapsed ? 72 : 240
  const mainMarginLg = sidebarCollapsed ? 'lg:ml-[5.5rem]' : 'lg:ml-64'

  return (
    <OfficeProvider>
    <PeticaoGateProvider>
    <MembroPerfilProvider>
    <div className="flex min-h-screen min-w-0 overflow-x-hidden" style={{ background: isLight ? '#F8F8F8' : '#000' }}>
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
        <div className={`flex items-center ${sidebarCollapsed ? 'flex-col gap-2 px-2 py-4' : 'gap-2.5 px-4 py-4'}`}>
          <div
            className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1"
            onClick={() => setShowSobre(true)}
          >
            <div
              style={{
                width: sidebarCollapsed ? 36 : 42,
                height: sidebarCollapsed ? 36 : 42,
                borderRadius: 10,
                overflow: 'hidden',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'rgba(212,175,55,0.1)',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt="Logo"
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                onError={(e) => {
                  e.currentTarget.style.display = 'none'
                }}
              />
            </div>
            {!sidebarCollapsed && (
              <div>
                <div className="font-black text-lg leading-none">
                  <span className="text-white">Mar</span>
                  <span className="text-gradient-gold">ple</span>
                </div>
                <div className="text-[7px] tracking-[0.25em] text-gray-500 mt-0.5">
                  INTELIGÊNCIA JURÍDICA
                </div>
              </div>
            )}
          </div>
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
            className="hidden lg:flex items-center justify-center w-8 h-8 rounded-lg flex-shrink-0 ml-auto"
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
          </button>
        </div>

        {/* Nav sections — scroll interno sempre do topo ao abrir */}
        <nav
          ref={sidebarNavRef}
          className={`flex-1 overflow-y-auto overscroll-contain ${sidebarCollapsed ? 'px-1.5' : 'px-3'}`}
        >
          {sidebarSections.map((section) => (
            <div key={section.title} className="mb-5">
              {!sidebarCollapsed && (
                <div
                  className="px-3 mb-2 text-[9px] font-bold tracking-[0.2em]"
                  style={{ color: '#555' }}
                >
                  {section.title}
                </div>
              )}
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const active = pathname === item.href
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMenuOpen(false)}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={`marple-sidebar-item relative flex items-center rounded-xl text-sm font-medium transition-all duration-200 ${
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
                      <Icon size={17} className="flex-shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                      {!sidebarCollapsed && item.href === '/chat' && <ChatUnreadBadge />}
                      {sidebarCollapsed && item.href === '/chat' && (
                        <span className="absolute right-1 top-1">
                          <ChatUnreadBadge />
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Consumo (cotas unificadas) */}
        <ConsumoSidebar collapsed={sidebarCollapsed} isLight={isLight} />

        {/* Usuário */}
        <div
          className={`mx-2 mb-3 rounded-2xl flex items-center ${sidebarCollapsed ? 'justify-center p-2' : 'gap-2.5 p-2.5'}`}
          style={{
            background: isLight ? '#FFFFFF' : 'rgba(255,255,255,0.02)',
            border: isLight ? '1px solid #EDEDED' : 'none',
          }}
        >
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs flex-shrink-0"
            style={{ background: 'linear-gradient(135deg, #D4AF37, #B8941F)', color: '#000' }}
            title={lawyer?.name || ''}
          >
            {initials}
          </div>
          {!sidebarCollapsed && (
            <>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-white truncate">{lawyer?.name}</div>
                <div className="text-[9px] truncate" style={{ color: '#666' }}>
                  {isAdmin ? 'Administrador' : 'Advogado'}
                </div>
              </div>
              <button
                onClick={async () => {
                  await supabase.auth.signOut()
                  router.push('/login')
                }}
                style={{ color: '#666' }}
                aria-label="Sair"
              >
                <LogOut size={15} />
              </button>
            </>
          )}
        </div>
      </aside>

      {/* MAIN */}
      <div
        className={`flex-1 flex flex-col min-w-0 ${mainMarginLg} transition-[margin] duration-300`}
        style={{
          background: isLight ? '#F8F8F8' : 'transparent',
          ['--marple-sidebar-w' as string]: `${sidebarWidth + 24}px`,
          ['--marple-header-offset' as string]: 'calc(4.5rem + env(safe-area-inset-top, 0px))',
        }}
      >
        {/* TOP NAV fixo + safe-area — sem espaço vazio acima; fundo sólido */}
        <header className="marple-dashboard-header flex items-center gap-2 sm:gap-3 px-3 sm:px-4 md:px-6 h-16 flex-shrink-0">
          <div
            className="flex items-center gap-2 md:gap-3 flex-1 min-w-0 px-2.5 sm:px-3 md:px-5 h-14 rounded-2xl overflow-hidden"
            style={{
              background: isLight ? '#FFFFFF' : '#14120C',
              border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.1)',
            }}
          >
            {/* Hambúrguer só entre 768px e 1023px — no celular a barra de baixo substitui o menu */}
            <button
              type="button"
              className="hidden md:flex lg:hidden items-center justify-center w-9 h-9 rounded-xl flex-shrink-0"
              onClick={() => setMenuOpen(true)}
              aria-label="Abrir menu"
              style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: isLight ? '#1E1E1E' : '#fff' }}
            >
              <Menu size={18}/>
            </button>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                overflow: 'hidden',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'transparent',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt="Logo"
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                onError={(e) => {
                  e.currentTarget.style.display = 'none'
                }}
              />
            </div>
            <div className="w-px h-6 hidden md:block flex-shrink-0" style={{ background: 'rgba(255,255,255,0.1)' }} />
            <TopNavLinks items={topNav} pathname={pathname} isLight={isLight} />
            <div className="hidden md:flex lg:hidden flex-shrink-0">
              <OfficeSelector isLight={isLight} compactBelow="xl" />
            </div>
            <div className="flex items-center gap-2 ml-auto relative">
              {showSearch && (
                <div className="absolute right-0 top-12 w-80 z-50">
                  <input
                    autoFocus
                    value={searchTerm}
                    onChange={(e) => doSearch(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && searchTerm) {
                        const rota = rotaMap[categoriaTop || ''] || '/jurisprudencia'
                        localStorage.setItem('marple_search', searchTerm)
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
                            localStorage.setItem('marple_search', searchTerm)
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
                  setShowProfile(false)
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
                  setShowProfile(false)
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

              <div className="relative">
                <button
                  aria-label="Perfil"
                  onClick={() => {
                    setShowProfile((s) => !s)
                    setShowSearch(false)
                    setShowNotif(false)
                  }}
                  className="relative w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs transition-all hover:scale-105 overflow-hidden"
                  style={{ background: lawyer?.logo_url ? '#fff' : 'linear-gradient(135deg, #D4AF37, #B8941F)', color: '#000', border: lawyer?.logo_url ? '1px solid rgba(212,175,55,0.3)' : 'none' }}
                >
                  {lawyer?.logo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={lawyer.logo_url} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>
                  ) : initials}
                  {progressoCadastro && !progressoCadastro.completo && (
                    <span
                      className="absolute top-0 right-0 w-2.5 h-2.5 rounded-full"
                      style={{
                        background: '#D9A21B',
                        boxShadow: `0 0 0 2px ${isLight ? '#FFFFFF' : '#14120C'}`,
                      }}
                      aria-label="Cadastro incompleto"
                    />
                  )}
                </button>
                {showProfile && (
                  <div
                    className="absolute right-0 top-12 w-64 rounded-2xl p-4 z-30 max-h-[calc(100vh-7rem)] overflow-y-auto"
                    style={{ background: isLight ? '#FFFFFF' : '#141410', border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.2)', boxShadow: isLight ? '0 10px 30px rgba(0,0,0,0.10)' : '0 12px 40px rgba(0,0,0,0.6)' }}
                  >
                    <div
                      className="flex items-center gap-3 mb-3 pb-3"
                      style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}
                    >
                      <div
                        className="w-11 h-11 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 overflow-hidden"
                        style={{ background: lawyer?.logo_url ? '#fff' : 'linear-gradient(135deg, #D4AF37, #B8941F)', color: '#000', border: lawyer?.logo_url ? '1px solid rgba(212,175,55,0.3)' : 'none' }}
                      >
                        {lawyer?.logo_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={lawyer.logo_url} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>
                        ) : initials}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>{lawyer?.name}</div>
                        <div className="text-[10px] truncate" style={{ color: isLight ? '#6B7280' : '#666' }}>{lawyer?.email}</div>
                      </div>
                    </div>
                    <div className="space-y-1 text-xs mb-3">
                      <div className="flex justify-between">
                        <span style={{ color: isLight ? '#6B7280' : '#666' }}>OAB</span>
                        <span style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
                          {lawyer?.oab_uf} {lawyer?.oab_number}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span style={{ color: isLight ? '#6B7280' : '#666' }}>Plano</span>
                        <span className="capitalize" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>{lawyer?.plan}</span>
                      </div>
                      <div className="flex justify-between">
                        <span style={{ color: isLight ? '#6B7280' : '#666' }}>Documentos</span>
                        <span style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
                          {cotaResumo?.ilimitado
                            ? 'Uso ilimitado'
                            : `${cotaResumo?.usado ?? '—'}/${cotaResumo?.limite ?? '—'}`}
                        </span>
                      </div>
                    </div>
                    <div
                      className="pt-2 mb-1 space-y-0.5"
                      style={{ borderTop: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)' }}
                    >
                      <div className="px-3 py-1.5 text-[10px] font-bold tracking-wide uppercase" style={{ color: isLight ? '#9E9E9E' : '#666' }}>
                        Tema: {themeMenuLabel(themePref)}
                      </div>
                      {THEME_MENU_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => void persistThemePreference(opt.id)}
                          className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs transition-colors duration-200 border border-transparent hover:border-[rgba(212,175,55,0.25)] hover:bg-[rgba(212,175,55,0.08)]"
                          style={{
                            color: themePref === opt.id ? '#D4AF37' : isLight ? '#374151' : '#aaa',
                            background: themePref === opt.id ? 'rgba(212,175,55,0.08)' : 'transparent',
                          }}
                        >
                          {opt.id === 'light' ? <Sun size={14} /> : opt.id === 'dark' ? <Moon size={14} /> : <Settings size={14} />}
                          {opt.label}
                        </button>
                      ))}
                      {[
                        { href: '/equipe', icon: Briefcase, label: 'Gerenciar equipe' },
                        { href: '/institucional?tab=cargos', icon: ShieldCheck, label: 'Permissões' },
                        { href: '/configuracoes', icon: Settings, label: 'Configurações da conta' },
                        { href: '/assinatura#historico', icon: Receipt, label: 'Emissões e faturas' },
                      ].map(({ href, icon: Icon, label }) => (
                        <Link
                          key={label}
                          href={href}
                          onClick={() => setShowProfile(false)}
                          className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs transition-colors duration-200 border border-transparent hover:border-[rgba(212,175,55,0.25)] hover:bg-[rgba(212,175,55,0.08)]"
                          style={{ color: isLight ? '#374151' : '#aaa' }}
                        >
                          <Icon size={14} /> {label}
                        </Link>
                      ))}
                    </div>
                    <button
                      onClick={async () => {
                        await supabase.auth.signOut()
                        router.push('/login')
                      }}
                      className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs transition-colors duration-200 border border-transparent hover:border-[rgba(239,68,68,0.25)] hover:bg-red-500/10"
                      style={{ color: isLight ? '#DC2626' : '#EF4444' }}
                    >
                      <LogOut size={14} /> Sair
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main
          className="marple-dashboard-main flex-1 min-h-0 min-w-0 overflow-x-hidden overflow-y-auto pb-2"
          style={{ background: isLight ? '#F8F8F8' : 'transparent' }}
        >
          {children}
        </main>
      </div>
      {menuOpen && (
        <div
          className="fixed inset-0 z-40 hidden md:block lg:hidden"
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
        onOpenSupport={() => setSupportOpen(true)}
        onSignOut={async () => {
          await supabase.auth.signOut()
          router.push('/login')
        }}
      />
      <SupportChat defaultOpen={supportOpen} />
      {showSobre && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(12px)' }} onClick={() => setShowSobre(false)}>
          <div className="w-full max-w-2xl rounded-3xl p-8 overflow-auto max-h-[85vh]" style={{ background: isLight ? '#FFFFFF' : '#0A0A0A', border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.25)', boxShadow: isLight ? '0 20px 60px rgba(0,0,0,0.12)' : '0 20px 60px rgba(0,0,0,0.7)' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                {/* Logo sempre em fundo escuro para garantir visibilidade */}
                <div style={{ width: 48, height: 48, borderRadius: 12, overflow: 'hidden', background: '#1A1A14', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/logo.png" alt="Marple" style={{ width: '80%', height: '80%', objectFit: 'contain' }}/>
                </div>
                <div>
                  <div className="text-2xl font-black">
                    <span className="text-gradient-gold">Mar</span>
                    <span style={{ color: isLight ? '#1E1E1E' : '#ffffff' }}>ple</span>
                  </div>
                  <div className="text-[10px] tracking-[0.25em]" style={{ color: isLight ? '#9E9E9E' : '#6b7280' }}>INTELIGÊNCIA JURÍDICA COM IA</div>
                </div>
              </div>
              <button onClick={() => setShowSobre(false)} style={{ color: isLight ? '#9E9E9E' : '#6b7280', fontSize: 22, lineHeight: 1 }} aria-label="Fechar">×</button>
            </div>
            <div className="space-y-5 text-sm leading-relaxed" style={{ color: isLight ? '#374151' : '#d1d5db' }}>
              <p className="text-base" style={{ color: isLight ? '#1E1E1E' : '#ffffff' }}>O <strong className="text-gradient-gold">Marple</strong> é uma plataforma SaaS de inteligência artificial voltada para advogados especializados em Direito Previdenciário brasileiro.</p>
              <div>
                <h3 className="font-bold mb-2" style={{ color: isLight ? '#A8770F' : '#F5C518' }}>🎯 Nossa Missão</h3>
                <p>Democratizar o acesso à tecnologia jurídica de ponta, permitindo que advogados previdenciaristas atuem com mais precisão, velocidade e confiança — sem abrir mão do julgamento humano.</p>
              </div>
              <div>
                <h3 className="font-bold mb-2" style={{ color: isLight ? '#A8770F' : '#F5C518' }}>⚡ O que o Marple faz</h3>
                <ul className="space-y-1.5 pl-4">
                  <li>• Geração de petições previdenciárias com IA (31 agentes especializados)</li>
                  <li>• Análise previdenciária completa com parecer técnico, histórico jurídico e antecedentes</li>
                  <li>• IA Consultora jurídica com histórico permanente de conversas</li>
                  <li>• Gestão completa de clientes com importação/exportação em massa</li>
                  <li>• Banco de jurisprudências próprio e atualizável</li>
                  <li>• Gestão de equipe com estatísticas por membro</li>
                  <li>• Pagamentos via PIX e cartão de crédito</li>
                </ul>
              </div>
              <div>
                <h3 className="font-bold mb-2" style={{ color: isLight ? '#A8770F' : '#F5C518' }}>⚠️ Importante</h3>
                <p>O Marple é um <strong style={{ color: isLight ? '#1E1E1E' : '#ffffff' }}>acelerador com revisão humana</strong>. Todas as peças e análises geradas pela IA devem ser revisadas e assinadas pelo advogado responsável antes de qualquer uso profissional.</p>
              </div>
              <div>
                <h3 className="font-bold mb-2" style={{ color: isLight ? '#A8770F' : '#F5C518' }}>📞 Contato</h3>
                <p>Suporte: <span style={{ color: '#D4AF37' }}>suporte@marple.com.br</span></p>
                <p>Privacidade: <span style={{ color: '#D4AF37' }}>privacidade@marple.com.br</span></p>
              </div>
              <div className="pt-2 border-t" style={{ borderColor: isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)' }}>
                <p className="text-xs text-center" style={{ color: isLight ? '#9E9E9E' : '#6b7280' }}>© 2026 Marple · Versão 1.0.0 · Todos os direitos reservados</p>
              </div>
            </div>
          </div>
        </div>
      )}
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
          Este módulo está desativado para o escritório.
        </div>
      )}

      <AtalhosTecladoModal open={showAtalhos} isLight={isLight} onClose={() => setShowAtalhos(false)} />

      <GuidedTour open={tourOpen} isLight={isLight} onFinish={concluirTutorial} />
    </div>
    </MembroPerfilProvider>
    </PeticaoGateProvider>
    </OfficeProvider>
  )
}
