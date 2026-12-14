'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { motion } from 'framer-motion'
import {
  LayoutDashboard,
  Users,
  DollarSign,
  Cpu,
  LifeBuoy,
  Settings,
  Lock,
  Key,
  Save,
  Loader2,
  TrendingUp,
  LogOut,
  Search,
  CheckCircle,
  XCircle,
  AlertCircle,
  FileText,
  Shield,
  CreditCard,
  Bell,
  Mail,
  Menu,
  X,
  ArrowLeft,
  Moon,
  Sun,
  BarChart3,
  FlaskConical,
  Clock,
  Play,
  RefreshCw,
  Wallet,
  Package,
  UserCheck,
  UserX,
  CalendarDays,
  Percent,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import * as XLSX from 'xlsx'
import { GlassCard } from '@/components/GlassCard'
import { ScrollFade } from '@/components/ScrollFade'
import { AdminOabTabelas } from '@/components/admin/AdminOabTabelas'
import { AdminAbRegressao } from '@/components/admin/AdminAbRegressao'
import { AdminBaseJuridica } from '@/components/admin/AdminBaseJuridica'
import { AdminFaq } from '@/components/admin/AdminFaq'
import { AdminFeedbacks } from '@/components/feedback/AdminFeedbacks'
import { AdminSegurancaJuridica } from '@/components/admin/AdminSegurancaJuridica'
import { AdminSegurancaOps } from '@/components/admin/AdminSegurancaOps'
import { AdminLgpdStatus } from '@/components/admin/AdminLgpdStatus'
import { FilaCorrecaoPainel } from '@/components/modelos/FilaCorrecaoPainel'
import { isSuperAdmin } from '@/lib/auth/super-admin'
import {
  filtrarMenuAdminPorPapel,
  isAdminConteudoLawyer,
  podeAcessarAdminPanel,
} from '@/lib/auth/admin-conteudo'
import { fetchOwnLawyerProfile } from '@/lib/auth/lawyer-profile'
import {
  LineChart,
  Line,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
} from 'recharts'
import type { Database } from '@/lib/supabase/database.types'
import {
  PLANOS_ADMIN_PAGOS as PLANOS_ADMIN_UI,
  labelPlanoAdmin,
  precoPlanoAdmin,
} from '@/lib/planos/labels-admin'
import {
  fmtBrl,
  fmtNum,
  fmtPct,
  fmtTokensK,
  labelOuTraco,
  numSafe,
} from '@/lib/admin/format'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

type IaUsageRow = {
  acao?: string
  nome?: string | null
  plan?: string | null
  plano?: string | null
  custo_brl?: number | null
  custo?: number | null
  requisicoes?: number | null
  chamadas?: number | null
}

interface Lawyer {
  id: string
  name: string
  email: string
  oab_number: string
  oab_uf: string
  plan: string
  role: string
  papel_plataforma?: string | null
  is_super_admin?: boolean | null
  docs_trial_used: number
  created_at: string
  status?: string
}

export default function AdminPanel() {
  const router = useRouter()
  const [lawyer, setLawyer] = useState<Lawyer | null>(null)
  const [allLawyers, setAllLawyers] = useState<Lawyer[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('dashboard')
  const [search, setSearch] = useState('')
  const [perfilForm, setPerfilForm] = useState({ name: '', email: '' })
  const [savingPerfil, setSavingPerfil] = useState(false)
  const [savedPerfil, setSavedPerfil] = useState(false)
  const [newPwd, setNewPwd] = useState('')
  const [currentPwd, setCurrentPwd] = useState('')
  const [confirmPwd, setConfirmPwd] = useState('')
  const [pwdMsg, setPwdMsg] = useState('')
  const [tickets, setTickets] = useState<any[]>([])
  const [selectedTicket, setSelectedTicket] = useState<any>(null)
  const [adminReply, setAdminReply] = useState('')
  const [sendingReply, setSendingReply] = useState(false)
  const [logs, setLogs] = useState<any[]>([])
  const [cronTarefas, setCronTarefas] = useState<Array<{ id: string; label: string }>>([])
  const [cronExecucoes, setCronExecucoes] = useState<
    Array<{
      id: string
      tarefa: string
      status: string
      inicio: string
      fim: string
      duracao_ms: number
      erro: string | null
      origem: string
    }>
  >([])
  const [cronMigrationPendente, setCronMigrationPendente] = useState(false)
  const [cronLoading, setCronLoading] = useState(false)
  const [cronRodando, setCronRodando] = useState<string | null>(null)
  const [cronMsg, setCronMsg] = useState('')
  const [totalDocs, setTotalDocs] = useState(0)
  const [docsHoje, setDocsHoje] = useState(0)
  const [docsSemana, setDocsSemana] = useState(0)
  const [docsMes, setDocsMes] = useState(0)
  const [cadastrosHoje, setCadastrosHoje] = useState(0)
  const [cadastrosSemana, setCadastrosSemana] = useState(0)
  const [cadastrosMes, setCadastrosMes] = useState(0)
  const [usuariosAtivos, setUsuariosAtivos] = useState(0)
  const [tokensCusto, setTokensCusto] = useState(0)
  const [lastUpdate, setLastUpdate] = useState(new Date())
  const [periodoFin, setPeriodoFin] = useState<'dia' | 'semana' | 'mes' | 'ano'>('mes')
  const [receitaPeriodo, setReceitaPeriodo] = useState(0)
  const [totalLawyersReal, setTotalLawyersReal] = useState(0)
  const [searchUsers, setSearchUsers] = useState('')
  const [sortField, setSortField] = useState('created_at')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [docsPerUser, setDocsPerUser] = useState<Record<string, number>>({})
  const [usuariosInativos, setUsuariosInativos] = useState(0)
  const [planoMaisVendido, setPlanoMaisVendido] = useState('')
  const [receitaHoje, setReceitaHoje] = useState(0)
  const [gastoTotal, setGastoTotal] = useState(0)
  const [lucroTotal, setLucroTotal] = useState(0)
  const [allDocsAdmin, setAllDocsAdmin] = useState<any[]>([])
  const [alertas, setAlertas] = useState<string[]>([])
  const [periodoTabela, setPeriodoTabela] = useState<'dia' | 'semana' | 'mes' | 'ano' | 'todos'>('todos')
  const [menuOpen, setMenuOpen] = useState(false)
  const [newsletterSubs, setNewsletterSubs] = useState<any[]>([])
  const [newsletterEnvios, setNewsletterEnvios] = useState<any[]>([])
  const [emailLembretes, setEmailLembretes] = useState<any[]>([])
  const [docsAtivacao, setDocsAtivacao] = useState<{ lawyer_id: string; created_at: string }[]>([])
  const [dryRunBusy, setDryRunBusy] = useState(false)
  const [consumoAdmin, setConsumoAdmin] = useState<{
    periodo: string
    total: number
    pertoDoLimite: number
    alertas: any[]
    usuarios: any[]
    porEscritorio: any[]
  } | null>(null)
  const [dryRunResult, setDryRunResult] = useState<any>(null)
  const [darkMode, setDarkMode] = useState(true)
  const [isLight, setIsLight] = useState(false)
  const [iaUsage, setIaUsage] = useState<{
    mes?: string
    mes_inicio?: string
    total_custo_brl?: number
    total_requisicoes?: number
    total_chamadas?: number
    total_input_tokens?: number
    total_output_tokens?: number
    por_acao?: IaUsageRow[]
    por_usuario?: (IaUsageRow & { user_id?: string; email?: string })[]
    por_plano?: IaUsageRow[]
    alertas_custo?: {
      user_id: string
      nome: string
      plan: string
      custo_brl: number
      preco_plano_brl: number
      percentual: number
    }[]
    aviso?: string
  } | null>(null)

  const MODELO_PRINCIPAL_LABEL = 'claude-sonnet-5-5'
  const [iaCusto, setIaCusto] = useState<any>(null)
  const [iaCustoLoading, setIaCustoLoading] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem('theme')
    if (saved === 'light') { setDarkMode(false); return }
    if (saved === 'dark') { setDarkMode(true); return }
    setDarkMode(window.matchMedia('(prefers-color-scheme: dark)').matches)
  }, [])

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.remove('light')
      localStorage.setItem('theme', 'dark')
    } else {
      document.documentElement.classList.add('light')
      localStorage.setItem('theme', 'light')
    }
  }, [darkMode])

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    async function init() {
      const { data: { session } } = await supabase.auth.getSession()
      let user = session?.user ?? null

      if (!user) {
        const { data: { user: fetched } } = await supabase.auth.getUser()
        user = fetched
      }
      if (!user) {
        router.push('/login')
        return
      }

      const { data, error } = await fetchOwnLawyerProfile(supabase, user)
      if (error) console.error('lawyers query:', null, error)
      const accessFields = data as {
        role?: string | null
        is_super_admin?: boolean | null
        papel_plataforma?: string | null
        status?: string | null
      } | null
      if (!podeAcessarAdminPanel(accessFields)) {
        router.replace('/dashboard')
        return
      }
      const profile = data as unknown as Lawyer
      setLawyer(profile)
      setPerfilForm({ name: profile.name || '', email: profile.email || '' })
      const souSuper = isSuperAdmin(accessFields)
      // Admin de conteúdo: vai para área permitida (sem dados de usuários/financeiro).
      if (!souSuper && isAdminConteudoLawyer(accessFields)) {
        router.replace('/admin/modelos-prontos')
        return
      }

      // Lista de usuários: só super admin.
      let lawyersData: Lawyer[] = []
      if (souSuper) {
        const usersRes = await fetch('/api/admin/usuarios')
        if (usersRes.status === 403 || usersRes.status === 401) {
          router.replace('/dashboard')
          return
        }
        const usersJson = await usersRes.json().catch(() => ({}))
        lawyersData = (usersJson.lawyers || []) as Lawyer[]
        console.log('lawyers query:', lawyersData.length, usersRes.ok ? null : usersJson.error)
        setAllLawyers(lawyersData)
      }

      const totalLawyersCount = lawyersData.length

      const mrrInit = lawyersData.reduce((sum: number, l: Lawyer) => {
        const prices: Record<string, number> = {
          starter: 97,
          plus: 197,
          premium: 397,
          enterprise: 797,
        }
        return sum + (prices[l.plan] || 0)
      }, 0)
      setReceitaPeriodo(mrrInit)

      // Dados cross-tenant só via API protegida (não confiar em RLS do client).
      const dashRes = await fetch('/api/admin/dashboard')
      if (dashRes.status === 403 || dashRes.status === 401) {
        router.replace('/dashboard')
        return
      }
      const dash = await dashRes.json().catch(() => ({}))

      const agora = new Date()
      const hoje = new Date(agora.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }))
      hoje.setHours(0, 0, 0, 0)

      const ativos = (dash.docs_ativos_mes || []) as { lawyer_id: string }[]
      const uniqueAtivos = new Set(ativos.map((d) => d.lawyer_id)).size
      const allDocs = (dash.docs_por_lawyer || []) as { lawyer_id: string }[]
      const docsMap: Record<string, number> = {}
      allDocs.forEach((d) => {
        docsMap[d.lawyer_id] = (docsMap[d.lawyer_id] || 0) + 1
      })
      setDocsPerUser(docsMap)

      const lawyersDataList = lawyersData
      const inativos = lawyersDataList.filter((l) => !ativos.find((a) => a.lawyer_id === l.id)).length
      setUsuariosInativos(inativos)

      const planCount: Record<string, number> = {}
      lawyersDataList.forEach((l) => {
        if (l.plan && l.plan !== 'trial') planCount[l.plan] = (planCount[l.plan] || 0) + 1
      })
      const top = Object.entries(planCount).sort((a, b) => b[1] - a[1])[0]
      setPlanoMaisVendido(top ? `${top[0]} (${top[1]} users)` : 'Nenhum')

      const recHoje = lawyersDataList
        .filter((l: Lawyer) => new Date(l.created_at) >= hoje && l.plan !== 'trial')
        .reduce((s: number, l: Lawyer) => {
          const prices: Record<string, number> = { starter: 97, plus: 197, premium: 397, enterprise: 797 }
          return s + (prices[l.plan] || 0)
        }, 0)
      setReceitaHoje(recHoje)

      const totalDocsCount = Number(dash.total_docs || 0)
      const docsHojeCount = Number(dash.docs_hoje || 0)
      const docsSemanaCount = Number(dash.docs_semana || 0)
      const docsMesCount = Number(dash.docs_mes || 0)
      const cadastrosHojeCount = Number(dash.cadastros_hoje || 0)
      const cadastrosSemanaCount = Number(dash.cadastros_semana || 0)
      const cadastrosMesCount = Number(dash.cadastros_mes || 0)

      const totalDocsAll = Object.values(docsMap).reduce((s, v) => s + v, 0)
      const gasto = parseFloat((totalDocsAll * 0.08 * 5.5).toFixed(2))
      setGastoTotal(gasto)
      setLucroTotal(parseFloat((mrrInit - gasto).toFixed(2)))

      setTotalDocs(totalDocsCount)
      setDocsHoje(docsHojeCount)
      setDocsSemana(docsSemanaCount)
      setDocsMes(docsMesCount)
      setCadastrosHoje(cadastrosHojeCount)
      setCadastrosSemana(cadastrosSemanaCount)
      setCadastrosMes(cadastrosMesCount)
      setUsuariosAtivos(uniqueAtivos)
      setTokensCusto(parseFloat((totalDocsCount * 0.015).toFixed(2)))
      setTotalLawyersReal(totalLawyersCount || 0)
      setLastUpdate(new Date())
      setAllDocsAdmin(dash.documentos || [])

      const trialLawyersInit = lawyersDataList.filter((l) => l.plan === 'trial').length
      const paidLawyersInit = lawyersDataList.filter((l) => l.plan !== 'trial').length
      const tokensCustoInit = parseFloat((totalDocsCount * 0.015).toFixed(2))
      const alertasList: string[] = []
      if (cadastrosHojeCount === 0) alertasList.push('⚠️ Nenhum novo cadastro hoje')
      if (docsHojeCount === 0) alertasList.push('⚠️ Nenhum documento gerado hoje')
      if (mrrInit === 0) alertasList.push('🚨 MRR zerado — verifique os pagamentos')
      if (trialLawyersInit > paidLawyersInit * 2) alertasList.push('📊 Muitos usuários em trial — considere uma campanha de conversão')
      if (tokensCustoInit > mrrInit * 0.3) alertasList.push('💸 Custo de API acima de 30% da receita')
      setAlertas(alertasList)

      setTickets(dash.tickets || [])
      setNewsletterSubs(dash.newsletter_subscribers || [])
      setNewsletterEnvios(dash.newsletter_envios || [])
      setEmailLembretes(dash.email_lembretes || [])
      setDocsAtivacao((dash.docs_ativacao || []) as { lawyer_id: string; created_at: string }[])
      setLogs(dash.audit_logs || [])

      const iaRes = await fetch('/api/admin/ia-usage')
      if (iaRes.ok) {
        const iaJson = await iaRes.json().catch(() => ({}))
        if (iaJson.ok) setIaUsage(iaJson)
      }

      setLoading(false)
    }
    init()

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') router.push('/login')
    })

    return () => subscription.unsubscribe()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const interval = setInterval(() => {
      setLastUpdate(new Date())
    }, 60000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (tab === 'crons') {
      void carregarCrons()
    }
  }, [tab])

  useEffect(() => {
    if (tab !== 'consumo') return
    let cancelado = false
    void (async () => {
      try {
        const res = await fetch('/api/admin/consumo')
        if (!res.ok || cancelado) return
        setConsumoAdmin(await res.json())
      } catch {
        /* rede */
      }
    })()
    return () => {
      cancelado = true
    }
  }, [tab])

  const [logExpandido, setLogExpandido] = useState<string | null>(null)

  useEffect(() => {
    const mrrVal = allLawyers.reduce((sum, l) => {
      const prices: Record<string, number> = {
        starter: 97,
        plus: 197,
        premium: 397,
        enterprise: 797,
      }
      return sum + (prices[l.plan] || 0)
    }, 0)
    if (periodoFin === 'mes') setReceitaPeriodo(mrrVal)
    else if (periodoFin === 'ano') setReceitaPeriodo(mrrVal * 12)
    else if (periodoFin === 'semana') setReceitaPeriodo(Math.round(mrrVal / 4))
    else if (periodoFin === 'dia') setReceitaPeriodo(Math.round(mrrVal / 30))
  }, [periodoFin, allLawyers])

  if (loading)
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ background: isLight ? '#F8F8F8' : '#0A0A0A' }}
      >
        <div
          className="w-8 h-8 rounded-full border-2 animate-spin"
          style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
        />
      </div>
    )

  const sidebarSectionsRaw = [
    {
      title: 'PAINEL',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'advogados', label: 'Advogados', icon: Users },
        { id: 'documentos_admin', label: 'Documentos', icon: FileText },
        { id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
      ],
    },
    {
      title: 'FINANCEIRO',
      items: [
        { id: 'financeiro', label: 'Financeiro', icon: DollarSign },
        { id: 'assinaturas', label: 'Assinaturas', icon: CreditCard },
        { id: 'consumo', label: 'Consumo cotas', icon: BarChart3 },
      ],
    },
    {
      title: 'COMUNICAÇÃO',
      items: [
        { id: 'newsletter', label: 'Newsletters', icon: Mail },
        { id: 'lembretes', label: 'Lembretes', icon: Bell },
        { id: 'suporte', label: 'Suporte', icon: LifeBuoy },
        { id: 'feedbacks', label: 'Feedbacks', icon: LifeBuoy },
        { id: 'alertas', label: 'Alertas', icon: Bell },
      ],
    },
    {
      title: 'SISTEMA',
      items: [
        { id: 'ia_custo', label: 'Custo IA', icon: Cpu },
        { id: 'ab_qualidade', label: 'A/B & Regressão', icon: FlaskConical },
        { id: 'api', label: 'API Claude', icon: Cpu },
        { id: 'oab_tabelas', label: 'Tabelas OAB', icon: FileText },
        { id: 'base_juridica', label: 'Base jurídica', icon: FileText },
        { id: 'monitor_fontes', label: 'Monitor fontes', icon: Bell },
        { id: 'orientacoes', label: 'Orientações', icon: FileText },
        { id: 'cartilhas', label: 'Cartilhas', icon: FileText },
        { id: 'faq_chat', label: 'FAQ do chat', icon: FileText },
        { id: 'seguranca_juridica', label: 'Segurança jurídica', icon: Lock },
        { id: 'seguranca_ops', label: 'Segurança (SEC-2)', icon: Lock },
        { id: 'lgpd', label: 'LGPD', icon: Shield },
        { id: 'fila_modelos', label: 'Fila modelos', icon: FileText },
        { id: 'modelos_prontos', label: 'Modelos prontos', icon: FileText },
        { id: 'curso_conteudo', label: 'Curso', icon: FileText },
        { id: 'crons', label: 'Crons', icon: Clock },
        { id: 'sistema', label: 'Sistema', icon: Settings },
        { id: 'configuracao', label: 'Configuração', icon: Settings },
        { id: 'logs', label: 'Logs', icon: FileText },
      ],
    },
  ]

  const sidebarSections = filtrarMenuAdminPorPapel(sidebarSectionsRaw, {
    isSuper: isSuperAdmin(lawyer),
    isAdminConteudo: isAdminConteudoLawyer(lawyer),
  })

  const tabLabel =
    sidebarSections.flatMap((s) => s.items).find((i) => i.id === tab)?.label || 'Dashboard'

  const totalLawyers = allLawyers.length
  const paidLawyers = allLawyers.filter((l) => l.plan !== 'trial').length
  const trialLawyers = allLawyers.filter((l) => l.plan === 'trial').length
  const mrr = allLawyers.reduce((sum, l) => {
    const prices: Record<string, number> = {
      starter: 97,
      plus: 197,
      premium: 397,
      enterprise: 797,
    }
    return sum + (prices[l.plan] || 0)
  }, 0)

  const mrrData = (() => {
    const meses = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']
    const anoAtual = new Date().getFullYear()
    return meses.map((mes, i) => {
      const planPrices: Record<string, number> = { starter: 97, plus: 197, premium: 397, enterprise: 797 }
      const receita = allLawyers.filter(l => {
        const d = new Date(l.created_at)
        return d.getFullYear() === anoAtual && d.getMonth() === i && l.plan !== 'trial'
      }).reduce((s, l) => s + (planPrices[l.plan] || 0), 0)
      return { mes, receita }
    })
  })()

  const filtered = allLawyers.filter(
    (l) =>
      l.name?.toLowerCase().includes(search.toLowerCase()) ||
      l.email?.toLowerCase().includes(search.toLowerCase())
  )
  const planColors: Record<string, string> = {
    trial: '#EAB308',
    starter: '#888',
    plus: '#B8860B',
    premium: '#D4AF37',
    enterprise: '#9E9E9E',
  }

  const filteredUsers = allLawyers
    .filter(l => {
      const matchSearch = !searchUsers || l.name?.toLowerCase().includes(searchUsers.toLowerCase()) || l.email?.toLowerCase().includes(searchUsers.toLowerCase())
      if (!matchSearch) return false
      if (periodoTabela === 'todos') return true
      const data = new Date(l.created_at)
      const agora = new Date()
      if (periodoTabela === 'dia') {
        const hoje = new Date(agora.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }))
        hoje.setHours(0,0,0,0)
        return data >= hoje
      }
      if (periodoTabela === 'semana') {
        const semana = new Date(); semana.setDate(semana.getDate() - 7)
        return data >= semana
      }
      if (periodoTabela === 'mes') {
        const mes = new Date(); mes.setDate(1); mes.setHours(0,0,0,0)
        return data >= mes
      }
      if (periodoTabela === 'ano') {
        const ano = new Date(agora.getFullYear(), 0, 1)
        return data >= ano
      }
      return true
    })
    .sort((a: any, b: any) => {
      const va = a[sortField] || ''
      const vb = b[sortField] || ''
      return sortDir === 'asc' ? (va > vb ? 1 : -1) : (va < vb ? 1 : -1)
    })

  const filteredDocs = allDocsAdmin.filter(d => {
    if (periodoTabela === 'todos') return true
    const data = new Date(d.created_at)
    const agora = new Date()
    if (periodoTabela === 'dia') { const h = new Date(); h.setHours(0,0,0,0); return data >= h }
    if (periodoTabela === 'semana') { const s = new Date(); s.setDate(s.getDate()-7); return data >= s }
    if (periodoTabela === 'mes') { const m = new Date(); m.setDate(1); m.setHours(0,0,0,0); return data >= m }
    if (periodoTabela === 'ano') { const a = new Date(agora.getFullYear(),0,1); return data >= a }
    return true
  })

  const metricasLembretes = (() => {
    const tipos = ['cadastro_incompleto', 'primeira_peticao', 'trial_acabando', 'inativo'] as const
    const labels: Record<string, string> = {
      cadastro_incompleto: 'Cadastro incompleto',
      primeira_peticao: 'Primeira petição',
      trial_acabando: 'Trial acabando',
      inativo: 'Inativo',
    }
    return tipos.map((tipo) => {
      const rows = emailLembretes.filter((e) => e.tipo === tipo)
      const enviados = rows.length
      const abertos = rows.filter((e) => e.aberto_em).length
      const cliques = rows.filter((e) => e.clicado_em).length
      let ativaram = 0
      for (const e of rows) {
        const enviadoEm = e.enviado_em ? new Date(e.enviado_em).getTime() : 0
        if (!enviadoEm) continue
        if (tipo === 'primeira_peticao' || tipo === 'inativo' || tipo === 'cadastro_incompleto') {
          const gerouDepois = docsAtivacao.some(
            (d) => d.lawyer_id === e.user_id && new Date(d.created_at).getTime() > enviadoEm
          )
          if (gerouDepois) ativaram++
        } else if (tipo === 'trial_acabando') {
          const law = allLawyers.find((l) => l.id === e.user_id)
          if (law && law.plan !== 'trial') ativaram++
        }
      }
      return {
        tipo,
        label: labels[tipo],
        enviados,
        abertos,
        cliques,
        taxaAbertura: enviados ? Math.round((abertos / enviados) * 100) : 0,
        taxaClique: enviados ? Math.round((cliques / enviados) * 100) : 0,
        ativaram,
      }
    })
  })()

  async function rodarDryRunLembretes() {
    setDryRunBusy(true)
    setDryRunResult(null)
    try {
      const res = await fetch('/api/cron/lembretes-ativacao?dry=1')
      const data = await res.json()
      setDryRunResult(data)
    } catch (e: unknown) {
      setDryRunResult({ error: e instanceof Error ? e.message : 'erro' })
    } finally {
      setDryRunBusy(false)
    }
  }

  async function alterarStatusAdvogado(id: string, novoStatus: 'active' | 'suspended') {
    const res = await fetch(`/api/admin/usuarios/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: novoStatus }),
    })
    if (!res.ok) return
    setAllLawyers(prev => prev.map(l => l.id === id ? { ...l, status: novoStatus } : l))
  }

  async function alterarPlanoAdvogado(id: string, novoPlano: string) {
    const res = await fetch(`/api/admin/usuarios/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan: novoPlano }),
    })
    if (!res.ok) return
    setAllLawyers(prev => prev.map(l => (l.id === id ? { ...l, plan: novoPlano } : l)))
  }

  async function responderTicket(id: string) {
    if (!adminReply.trim()) return
    setSendingReply(true)
    await fetch(`/api/admin/tickets/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ admin_reply: adminReply, status: 'closed' }),
    })
    // Notificar advogado por email
    if (selectedTicket?.lawyer_email) {
      fetch('/api/enviar-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: selectedTicket.lawyer_email,
          name: selectedTicket.lawyer_name?.split(' ')[0] || 'Advogado',
          subject: 'Seu ticket foi respondido — Marple',
          html: `
            <div style="font-family: Georgia, serif; background: #0A0A0A; color: #fff; padding: 40px 20px;">
              <div style="max-width: 560px; margin: 0 auto;">
                <h1 style="font-size: 24px;"><span style="color:#fff">Mar</span><span style="color:#D4AF37">ple</span></h1>
                <div style="background: rgba(255,255,255,0.04); border: 1px solid rgba(212,175,55,0.2); border-radius: 16px; padding: 28px; margin-top: 20px;">
                  <h2 style="color:#D4AF37; margin:0 0 12px;">Seu chamado foi respondido! ✅</h2>
                  <p style="color:#ccc;">Título: <strong style="color:#fff">${selectedTicket.title}</strong></p>
                  <div style="background:rgba(212,175,55,0.08); border:1px solid rgba(212,175,55,0.2); border-radius:12px; padding:16px; margin:16px 0;">
                    <p style="color:#D4AF37; font-size:12px; margin:0 0 8px;">RESPOSTA DO SUPORTE:</p>
                    <p style="color:#ccc; margin:0;">${adminReply}</p>
                  </div>
                  <a href="${process.env.NEXT_PUBLIC_APP_URL}/suporte" style="display:inline-block; background:linear-gradient(135deg,#D4AF37,#F0D060); color:#000; font-weight:bold; padding:12px 24px; border-radius:10px; text-decoration:none; margin-top:8px;">Ver no Marple →</a>
                </div>
                <p style="color:#555; font-size:11px; text-align:center; margin-top:20px;">© 2026 Marple · Suporte</p>
              </div>
            </div>
          `
        }),
      }).catch(() => {})
    }
    setTickets(prev => prev.map(t => t.id === id ? { ...t, admin_reply: adminReply, status: 'closed' } : t))
    setSelectedTicket(null)
    setAdminReply('')
    setSendingReply(false)
  }

  async function mudarStatus(id: string, status: string) {
    const res = await fetch(`/api/admin/tickets/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    if (!res.ok) return
    setTickets(prev => prev.map(t => (t.id === id ? { ...t, status } : t)))
  }

  async function carregarCrons() {
    setCronLoading(true)
    setCronMsg('')
    try {
      const res = await fetch('/api/admin/cron')
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setCronMsg(json.error || 'Falha ao carregar crons')
        return
      }
      setCronTarefas(json.tarefas || [])
      setCronExecucoes(json.execucoes || [])
      setCronMigrationPendente(Boolean(json.migrationPendente))
    } catch {
      setCronMsg('Erro de rede ao carregar crons')
    } finally {
      setCronLoading(false)
    }
  }

  async function rodarCronAgora(tarefa: string | 'todas') {
    const label =
      tarefa === 'todas'
        ? 'todas as tarefas de cron'
        : `a tarefa "${tarefa}"`
    const ok = window.confirm(
      `Rodar ${label} agora? A execução pode levar alguns minutos.`,
    )
    if (!ok) return

    setCronRodando(tarefa)
    setCronMsg('')
    try {
      const body =
        tarefa === 'todas' ? { todas: true } : { tarefa }
      const res = await fetch('/api/admin/cron', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = (await res.json().catch(() => ({}))) as {
        error?: string
        status?: string
        duracao_ms?: number
        duracao_total_ms?: number
        erro?: string
        resultados?: { tarefa?: string; status?: string; erro?: string }[]
      }
      if (!res.ok) {
        setCronMsg(`Erro: ${json.error || 'Falha ao executar'}`)
        return
      }
      if (tarefa === 'todas') {
        const falhas = (json.resultados || []).filter(
          (r) => r.status && r.status !== 'ok' && r.status !== 'pulado',
        )
        setCronMsg(
          falhas.length
            ? `Diário com falhas (${json.duracao_total_ms ?? '?'} ms): ${falhas
                .map((f) => `${f.tarefa}: ${f.erro || f.status}`)
                .join(' · ')}`
            : `Diário concluído com sucesso (${json.duracao_total_ms ?? '?'} ms)`,
        )
      } else {
        const status = json.status || 'ok'
        const err = json.erro || json.error
        setCronMsg(
          err
            ? `${tarefa}: erro — ${err} (${json.duracao_ms ?? '?'} ms)`
            : `${tarefa}: ${status} (${json.duracao_ms ?? '?'} ms)`,
        )
      }
      await carregarCrons()
    } catch (e) {
      setCronMsg(
        `Erro de rede ao executar cron${e instanceof Error ? `: ${e.message}` : ''}`,
      )
    } finally {
      setCronRodando(null)
    }
  }

  async function salvarPerfilAdmin() {
    if (!lawyer) return
    setSavingPerfil(true)
    await supabase.from('lawyers').update({ name: perfilForm.name }).eq('id', lawyer.id)
    setSavingPerfil(false)
    setSavedPerfil(true)
    setTimeout(() => setSavedPerfil(false), 2000)
  }

  async function trocarSenhaAdmin() {
    setPwdMsg('')
    if (!currentPwd) { setPwdMsg('Digite sua senha atual.'); return }
    if (newPwd.length < 8) { setPwdMsg('A nova senha deve ter no mínimo 8 caracteres.'); return }
    if (newPwd !== confirmPwd) { setPwdMsg('As senhas novas não coincidem.'); return }
    if (!lawyer) return
    const { error: signErr } = await supabase.auth.signInWithPassword({ email: lawyer.email, password: currentPwd })
    if (signErr) { setPwdMsg('Senha atual incorreta.'); return }
    const { error } = await supabase.auth.updateUser({ password: newPwd })
    if (error) { setPwdMsg('Erro: ' + error.message); return }
    setPwdMsg('Senha alterada com sucesso!')
    setCurrentPwd(''); setNewPwd(''); setConfirmPwd('')
  }

  return (
    <div className="flex min-h-[100dvh] h-[100dvh] overflow-hidden admin-theme-root" style={{ background: isLight ? '#F8F8F8' : '#0A0A0A' }}>
      {/* SIDEBAR */}
      <aside
        className={`fixed top-0 left-0 bottom-0 z-50 flex flex-col transition-transform duration-300 ${menuOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}
        style={{
          width: 240,
          background: isLight ? '#FFFFFF' : '#111',
          borderRight: isLight ? '1px solid #EDEDED' : '1px solid #1A1A1A',
          margin: '0.75rem',
          borderRadius: 24,
          bottom: '0.75rem',
          height: 'calc(100dvh - 1.5rem)',
          maxHeight: 'calc(100dvh - 1.5rem)',
        }}
      >
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div
            style={{
              borderRadius: 10,
              width: 40,
              height: 40,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              overflow: 'hidden',
              background: 'rgba(212,175,55,0.1)',
            }}
          >
            <Image src="/logo.png" alt="Marple" width={40} height={40} className="object-contain" />
          </div>
          <div>
            <div className="font-black text-lg leading-none">
              <span className="text-white">Mar</span>
              <span className="text-gradient-gold">ple</span>
            </div>
            <div className="text-[7px] tracking-[0.25em] text-gray-500 mt-0.5">PAINEL ADMIN</div>
          </div>
          <button
            className="lg:hidden ml-auto"
            onClick={() => setMenuOpen(false)}
            style={{ color: '#666' }}
            aria-label="Fechar menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          <ScrollFade className="px-3 h-full scroll-area-sm" wrapperClassName="h-full min-h-0">
          {sidebarSections.map((section) => (
            <div key={section.title} className="mb-5">
              <div className="px-3 mb-2 text-[9px] font-bold tracking-[0.2em]" style={{ color: '#555' }}>
                {section.title}
              </div>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon
                  const active = tab === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        // FASE 4 / Q — gestão em rotas dedicadas
                        if (item.id === 'modelos_prontos') {
                          router.push('/admin/modelos-prontos')
                          return
                        }
                        if (item.id === 'monitor_fontes') {
                          router.push('/admin/monitor')
                          return
                        }
                        if (item.id === 'curso_conteudo') {
                          router.push('/admin/curso')
                          return
                        }
                        if (item.id === 'relatorios') {
                          router.push('/admin/relatorios')
                          return
                        }
                        if (item.id === 'orientacoes' || item.id === 'cartilhas') {
                          router.push('/institucional')
                          return
                        }
                        setTab(item.id)
                        setMenuOpen(false)
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left"
                      style={{
                        background: active
                          ? 'linear-gradient(to right, rgba(212,175,55,0.12), transparent)'
                          : 'transparent',
                        color: active ? '#D4AF37' : '#666',
                        border: 'none',
                      }}
                    >
                      <Icon size={17} /> {item.label}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
          </ScrollFade>
        </nav>

        <div className="px-3 pb-3 space-y-2">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors hover:bg-[rgba(212,175,55,0.06)]"
            style={{ color: '#888', border: '1px solid rgba(255,255,255,0.06)' }}
          >
            <ArrowLeft size={14} /> Voltar ao Dashboard
          </Link>
          <div
            className="p-2.5 rounded-2xl flex items-center gap-2.5"
            style={{ background: 'rgba(255,255,255,0.02)' }}
          >
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs flex-shrink-0"
              style={{ background: 'linear-gradient(135deg, #D4AF37, #B8941F)', color: '#000' }}
            >
              {lawyer?.name?.[0]?.toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold text-white truncate">{lawyer?.name}</div>
              <div className="text-[9px] truncate" style={{ color: '#A855F7' }}>Super Admin</div>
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
          </div>
        </div>
      </aside>

      {menuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          style={{ background: 'rgba(0,0,0,0.5)' }}
          onClick={() => setMenuOpen(false)}
        />
      )}

      {/* MAIN */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-y-auto overscroll-contain lg:ml-[264px]">
        {/* HEADER */}
        <header
          className="sticky top-0 z-30 flex items-center gap-4 px-8 py-4 flex-shrink-0"
          style={{
            background: isLight ? 'rgba(255,255,255,0.92)' : 'rgba(15,13,8,0.85)',
            backdropFilter: 'blur(20px)',
            borderBottom: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.12)',
          }}
        >
          <button
            className="lg:hidden flex items-center justify-center w-9 h-9 rounded-xl"
            onClick={() => setMenuOpen(true)}
            style={{
              background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
              border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.1)',
              color: isLight ? '#1E1E1E' : '#fff',
            }}
            aria-label="Abrir menu"
          >
            <Menu size={18} />
          </button>
          <div>
            <h2 className="text-lg font-bold text-white leading-none">{tabLabel}</h2>
            <p className="text-[10px] mt-1" style={{ color: isLight ? '#6B7280' : '#666' }}>
              Atualizado: {lastUpdate.toLocaleTimeString('pt-BR')}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <button
              type="button"
              aria-label="Alternar tema"
              onClick={() => setDarkMode((d) => !d)}
              className="w-9 h-9 rounded-full flex items-center justify-center transition-all"
              style={{
                color: isLight ? '#2C2C2C' : '#999',
                background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
                border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.08)',
              }}
            >
              {isLight ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <span
              className="text-xs px-3 py-1.5 rounded-full font-bold"
              style={{ background: 'rgba(168,85,247,0.15)', color: '#A855F7' }}
            >
              SUPER ADMIN
            </span>
          </div>
        </header>

        <div className="p-8 max-w-7xl mx-auto">
        {/* DASHBOARD */}
        {tab === 'dashboard' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              {[
                {
                  label: 'Total Advogados',
                  value: totalLawyersReal,
                  icon: Users,
                  color: '#D4AF37',
                },
                {
                  label: 'Assinantes Pagos',
                  value: paidLawyers,
                  icon: CheckCircle,
                  color: '#22C55E',
                },
                {
                  label: 'Em Trial',
                  value: trialLawyers,
                  icon: AlertCircle,
                  color: '#EAB308',
                },
                {
                  label: 'MRR',
                  value: `R$ ${mrr.toLocaleString('pt-BR')}`,
                  icon: DollarSign,
                  color: '#A855F7',
                },
              ].map((s, i) => {
                const Icon = s.icon
                return (
                  <GlassCard key={i} intensity={1.2} style={{ padding: 20 }}>
                    <div className="flex items-start justify-between mb-2">
                      <div className="text-2xl font-black text-white">{s.value}</div>
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center"
                        style={{
                          background: `${s.color}1A`,
                          border: `1px solid ${s.color}33`,
                        }}
                      >
                        <Icon size={18} color={s.color} />
                      </div>
                    </div>
                    <div className="text-xs text-gray-400">{s.label}</div>
                  </GlassCard>
                )
              })}
            </div>

            {/* CARDS COMPLETOS */}
            <div className="grid grid-cols-4 gap-3 mb-6">
              {([
                { label: 'Receita Total (MRR)', value: `R$ ${mrr.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: '#22C55E', Icon: Wallet },
                { label: 'Gastos API (est.)', value: `R$ ${gastoTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: '#EF4444', Icon: DollarSign },
                { label: 'Lucro Bruto', value: `R$ ${lucroTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: '#D4AF37', Icon: TrendingUp },
                { label: 'Receita Hoje', value: `R$ ${Number(receitaHoje).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: '#D4AF37', Icon: CalendarDays },
                { label: 'Total Usuários', value: totalLawyersReal, color: '#D4AF37', Icon: Users },
                { label: 'Usuários Ativos', value: usuariosAtivos, color: '#22C55E', Icon: UserCheck },
                { label: 'Usuários Inativos', value: usuariosInativos, color: '#EF4444', Icon: UserX },
                { label: 'Plano Top', value: planoMaisVendido, color: '#F59E0B', Icon: Package },
                { label: 'Total Docs', value: totalDocs, color: '#D4AF37', Icon: FileText },
                { label: 'Docs Hoje', value: docsHoje, color: '#22C55E', Icon: FileText },
                { label: 'Docs Este Mês', value: docsMes, color: '#D4AF37', Icon: FileText },
                { label: 'Conversão', value: `${totalLawyersReal > 0 ? Math.round((paidLawyers/totalLawyersReal)*100) : 0}%`, color: '#D4AF37', Icon: Percent },
              ] as const).map(({ label, value, color, Icon }) => (
                <GlassCard key={label} intensity={0.8} style={{ padding: 16 }}>
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div className="text-xl font-black tabular-nums" style={{ color }}>{value}</div>
                    <Icon size={16} color={color} className="shrink-0 mt-1 opacity-80" />
                  </div>
                  <div className="text-[10px] text-gray-500">{label}</div>
                </GlassCard>
              ))}
            </div>

            {/* MÉTRICAS EM TEMPO REAL */}
            <div className="flex items-center justify-between mb-3 mt-6">
              <h3 className="font-bold text-white flex items-center gap-2">
                <span className="w-2 h-2 rounded-full animate-pulse" style={{ background: '#22C55E' }}/>
                Métricas em Tempo Real
              </h3>
              <span className="text-[10px] text-gray-500">Atualizado: {lastUpdate.toLocaleTimeString('pt-BR')}</span>
            </div>

            <div className="grid grid-cols-3 gap-4 mb-4">
              <GlassCard intensity={0.8} style={{ padding: 20 }}>
                <div className="text-xs font-bold mb-3 flex items-center gap-1.5" style={{ color: '#D4AF37' }}><FileText size={12} /> DOCUMENTOS GERADOS</div>
                <div className="space-y-2">
                  {[
                    { label: 'Hoje', value: docsHoje, color: '#22C55E' },
                    { label: 'Esta semana', value: docsSemana, color: '#3B82F6' },
                    { label: 'Este mês', value: docsMes, color: '#A855F7' },
                    { label: 'Total', value: totalDocs, color: '#D4AF37' },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="flex items-center justify-between">
                      <span className="text-xs text-gray-400">{label}</span>
                      <span className="text-sm font-bold" style={{ color }}>{value}</span>
                    </div>
                  ))}
                </div>
              </GlassCard>

              <GlassCard intensity={0.8} style={{ padding: 20 }}>
                <div className="text-xs font-bold mb-3 flex items-center gap-1.5" style={{ color: '#D4AF37' }}><Users size={12} /> CADASTROS</div>
                <div className="space-y-2">
                  {[
                    { label: 'Hoje', value: cadastrosHoje, color: '#22C55E' },
                    { label: 'Esta semana', value: cadastrosSemana, color: '#3B82F6' },
                    { label: 'Este mês', value: cadastrosMes, color: '#A855F7' },
                    { label: 'Total', value: totalLawyersReal, color: '#D4AF37' },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="flex items-center justify-between">
                      <span className="text-xs text-gray-400">{label}</span>
                      <span className="text-sm font-bold" style={{ color }}>{value}</span>
                    </div>
                  ))}
                </div>
              </GlassCard>

              <GlassCard intensity={0.8} style={{ padding: 20 }}>
                <div className="text-xs font-bold mb-3 flex items-center gap-1.5" style={{ color: '#22C55E' }}><Wallet size={12} /> FINANCEIRO & CUSTOS</div>
                <div className="space-y-2">
                  {[
                    { label: 'MRR', value: `R$ ${mrr.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: '#22C55E' },
                    { label: 'ARR', value: `R$ ${(mrr * 12).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: '#D4AF37' },
                    { label: 'Usuários ativos', value: usuariosAtivos, color: '#D4AF37' },
                    { label: 'Custo API (est. US$)', value: `US$ ${tokensCusto}`, color: '#F59E0B' },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="flex items-center justify-between">
                      <span className="text-xs text-gray-400">{label}</span>
                      <span className="text-sm font-bold" style={{ color }}>{value}</span>
                    </div>
                  ))}
                </div>
              </GlassCard>
            </div>

            {/* CONVERSÃO */}
            <GlassCard gold intensity={0.4} style={{ padding: 20 }}>
              <div className="text-xs font-bold mb-3 flex items-center gap-1.5" style={{ color: '#D4AF37' }}><Percent size={12} /> FUNIL DE CONVERSÃO</div>
              <div className="grid grid-cols-4 gap-4">
                {[
                  { label: 'Cadastros', value: totalLawyersReal, color: '#3B82F6' },
                  { label: 'Em Trial', value: trialLawyers, color: '#EAB308' },
                  { label: 'Pagantes', value: paidLawyers, color: '#22C55E' },
                  { label: 'Taxa conv.', value: totalLawyersReal > 0 ? `${Math.round((paidLawyers/totalLawyersReal)*100)}%` : '0%', color: '#D4AF37' },
                ].map(({ label, value, color }) => (
                  <div key={label} className="text-center p-3 rounded-xl" style={{ background: 'rgba(255,255,255,0.03)' }}>
                    <div className="text-2xl font-black mb-1" style={{ color }}>{value}</div>
                    <div className="text-[10px] text-gray-500">{label}</div>
                  </div>
                ))}
              </div>
            </GlassCard>

            <GlassCard intensity={0.3} style={{ padding: 24 }}>
              <h3 className="font-bold text-white mb-4 flex items-center gap-2">
                <TrendingUp size={18} color="#D4AF37" /> Receita Mensal (MRR)
              </h3>
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={mrrData}>
                  <XAxis
                    dataKey="mes"
                    stroke="#555"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis stroke="#555" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: 'rgba(20,18,10,0.95)',
                      border: '1px solid rgba(212,175,55,0.3)',
                      borderRadius: 12,
                      color: '#fff',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="receita"
                    stroke="#D4AF37"
                    strokeWidth={3}
                    dot={{ fill: '#D4AF37', r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </GlassCard>
          </motion.div>
        )}

        {/* ADVOGADOS */}
        {tab === 'advogados' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"/>
                <input value={searchUsers} onChange={e => setSearchUsers(e.target.value)}
                  placeholder="Buscar por nome ou email..." className="input-glass w-full pl-9 pr-4 text-sm" style={{ height: 40 }} spellCheck={true} />
              </div>
              <select value={periodoTabela} onChange={e => setPeriodoTabela(e.target.value as 'dia' | 'semana' | 'mes' | 'ano' | 'todos')} className="input-glass px-3 text-xs" style={{ height: 40 }}>
                <option value="todos">Todos os períodos</option>
                <option value="dia">Hoje</option>
                <option value="semana">Esta semana</option>
                <option value="mes">Este mês</option>
                <option value="ano">Este ano</option>
              </select>
              <select value={sortField} onChange={e => setSortField(e.target.value)} className="input-glass px-3 text-xs" style={{ height: 40 }}>
                <option value="created_at">Data cadastro</option>
                <option value="name">Nome</option>
                <option value="plan">Plano</option>
                <option value="docs_trial_used">Docs usados</option>
              </select>
              <button onClick={() => setSortDir(d => d === 'asc' ? 'desc' : 'asc')} className="px-3 py-2 rounded-lg text-xs" style={{ border: '1px solid rgba(255,255,255,0.1)', color: '#888' }}>
                {sortDir === 'asc' ? '↑' : '↓'}
              </button>
              <button onClick={() => {
                const dados = filteredUsers.map(l => ({
                  Nome: l.name, Email: l.email, Plano: l.plan,
                  Docs: docsPerUser[l.id] || 0,
                  Cadastro: new Date(l.created_at).toLocaleDateString('pt-BR'),
                  Status: l.status || 'active'
                }))
                const ws = XLSX.utils.json_to_sheet(dados)
                const wb = XLSX.utils.book_new()
                XLSX.utils.book_append_sheet(wb, ws, 'Advogados')
                XLSX.writeFile(wb, 'advogados-marple.xlsx')
              }} className="px-3 py-2 rounded-lg text-xs font-bold" style={{ background: 'rgba(34,197,94,0.15)', color: '#22C55E', border: '1px solid rgba(34,197,94,0.3)' }}>
                📊 Excel
              </button>
            </div>

            <GlassCard intensity={0.2} style={{ padding: 0, overflow: 'hidden' }}>
              <ScrollFade orientation="horizontal" fadeSize={40}>
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                      {['Nome', 'Email', 'Plano', 'Docs', 'Custo API', 'Receita', 'Lucro', 'Cadastro', 'Status', 'Papel', 'Ações'].map(h => (
                        <th key={h} className="text-left px-4 py-3 text-xs font-bold whitespace-nowrap" style={{ color: '#888' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map(l => {
                      const docs = docsPerUser[l.id] || 0
                      const custoApi = parseFloat((docs * 0.44).toFixed(2))
                      const receita = precoPlanoAdmin(l.plan)
                      const lucro = receita - custoApi
                      return (
                        <tr key={l.id} className="transition-all duration-200 hover:bg-[rgba(212,175,55,0.05)] hover:[box-shadow:inset_3px_0_0_rgba(212,175,55,0.5)]" style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                          <td className="px-4 py-3 text-white text-xs font-medium whitespace-nowrap">{l.name}</td>
                          <td className="px-4 py-3 text-gray-400 text-xs">{l.email}</td>
                          <td className="px-4 py-3">
                            <span className="text-[10px] px-2 py-1 rounded-full font-bold" style={{ background: `${planColors[l.plan] || '#888'}18`, color: planColors[l.plan] || '#888' }}>
                              {labelPlanoAdmin(l.plan)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-white text-xs font-bold">{docs}</td>
                          <td className="px-4 py-3 text-xs" style={{ color: '#F59E0B' }}>R$ {custoApi}</td>
                          <td className="px-4 py-3 text-xs font-bold" style={{ color: '#22C55E' }}>R$ {receita}</td>
                          <td className="px-4 py-3 text-xs font-bold" style={{ color: lucro >= 0 ? '#22C55E' : '#EF4444' }}>R$ {lucro.toFixed(2)}</td>
                          <td className="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">{new Date(l.created_at).toLocaleDateString('pt-BR')}</td>
                          <td className="px-4 py-3">
                            <select value={l.status || 'active'} onChange={e => alterarStatusAdvogado(l.id, e.target.value as 'active' | 'suspended')}
                              className="text-[10px] px-2 py-1 rounded-lg" style={{ background: '#1A1A1A', color: l.status === 'suspended' ? '#EF4444' : '#22C55E', border: '1px solid rgba(255,255,255,0.1)' }}>
                              <option value="active">Ativo</option>
                              <option value="suspended">Suspenso</option>
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={l.papel_plataforma || ''}
                              onChange={async (e) => {
                                const papel = e.target.value
                                const res = await fetch('/api/admin/usuarios/papel', {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({
                                    user_id: l.id,
                                    papel_plataforma: papel || null,
                                  }),
                                })
                                if (!res.ok) return
                                setAllLawyers((prev) =>
                                  prev.map((x) =>
                                    x.id === l.id
                                      ? {
                                          ...x,
                                          papel_plataforma: papel || null,
                                          role: papel === 'admin_conteudo' ? 'admin_conteudo' : x.role,
                                        }
                                      : x,
                                  ),
                                )
                              }}
                              className="text-[10px] px-2 py-1 rounded-lg"
                              style={{
                                background: '#1A1A1A',
                                color: l.papel_plataforma === 'admin_conteudo' ? '#D4AF37' : '#ccc',
                                border: '1px solid rgba(255,255,255,0.1)',
                              }}
                            >
                              <option value="">—</option>
                              <option value="admin_conteudo">Admin conteúdo</option>
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <select value={l.plan} onChange={e => alterarPlanoAdvogado(l.id, e.target.value)}
                              className="text-[10px] px-2 py-1 rounded-lg" style={{ background: '#1A1A1A', color: '#ccc', border: '1px solid rgba(255,255,255,0.1)' }}>
                              {(['trial','starter','plus','premium','enterprise'] as const).map(p => (
                                <option key={p} value={p}>{labelPlanoAdmin(p)}</option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </ScrollFade>
            </GlassCard>
            <div className="text-xs text-gray-500">{filteredUsers.length} advogados encontrados</div>
          </motion.div>
        )}

        {/* FINANCEIRO */}
        {tab === 'financeiro' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            {/* HEADER COM LOGO E FILTRO */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div style={{ width: 40, height: 40, borderRadius: 10, overflow: 'hidden', background: 'rgba(212,175,55,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/logo.png" alt="Marple" style={{ width: '100%', height: '100%', objectFit: 'contain' }}/>
                </div>
                <div>
                  <div className="font-bold text-white">Financeiro Marple</div>
                  <div className="text-[10px] text-gray-500">Dados em tempo real</div>
                </div>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                {(['dia', 'semana', 'mes', 'ano'] as const).map(p => (
                  <button key={p} onClick={() => setPeriodoFin(p)} className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all capitalize"
                    style={{ background: periodoFin === p ? 'rgba(212,175,55,0.15)' : 'transparent', color: periodoFin === p ? '#D4AF37' : '#666', border: periodoFin === p ? '1px solid rgba(212,175,55,0.3)' : '1px solid transparent' }}>
                    {p === 'dia' ? 'Hoje' : p === 'semana' ? 'Semana' : p === 'mes' ? 'Mês' : 'Ano'}
                  </button>
                ))}
              </div>
            </div>

            {/* KPIs PRINCIPAIS */}
            <div className="grid grid-cols-4 gap-4">
              {[
                { label: 'Receita (período)', value: `R$ ${receitaPeriodo.toLocaleString('pt-BR')}`, color: '#22C55E', sub: periodoFin },
                { label: 'MRR', value: `R$ ${mrr.toLocaleString('pt-BR')}`, color: '#D4AF37', sub: 'mensal recorrente' },
                { label: 'ARR', value: `R$ ${(mrr * 12).toLocaleString('pt-BR')}`, color: '#3B82F6', sub: 'anual projetado' },
                { label: 'Custo API Claude', value: `$${tokensCusto}`, color: '#F59E0B', sub: `~R$ ${(tokensCusto * 5.5).toFixed(2)}` },
              ].map(({ label, value, color, sub }) => (
                <GlassCard key={label} intensity={1} style={{ padding: 20 }}>
                  <div className="text-2xl font-black mb-1" style={{ color }}>{value}</div>
                  <div className="text-xs text-gray-400">{label}</div>
                  <div className="text-[10px] text-gray-600 mt-0.5">{sub}</div>
                </GlassCard>
              ))}
            </div>

            {/* LUCRO E CUSTO POR PLANO */}
            <GlassCard intensity={0.4} style={{ padding: 24 }}>
              <h3 className="font-bold text-white mb-4 flex items-center gap-2"><BarChart3 size={16} color="#D4AF37" /> Análise por Plano — Receita × Custo × Lucro</h3>
              <table className="w-full text-sm">
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                    {['Plano', 'Preço/mês', 'Usuários', 'Receita', 'Custo API (est.)', 'Custo Infra (est.)', 'Lucro', 'Margem'].map(h => (
                      <th key={h} className="text-left px-3 py-2 text-xs font-bold" style={{ color: '#888' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {PLANOS_ADMIN_UI.map(({ plano, label, preco, cor }) => {
                    const usuarios = allLawyers.filter(l => l.plan === plano).length
                    const receita = usuarios * preco
                    const custoApi = usuarios * 0.08 * 5.5
                    const custoInfra = usuarios * 2.5
                    const lucro = receita - custoApi - custoInfra
                    const margem = receita > 0 ? Math.round((lucro / receita) * 100) : 0
                    return (
                      <tr key={plano} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                        <td className="px-3 py-3"><span className="text-xs px-2 py-1 rounded-full font-bold" style={{ background: `${cor}18`, color: cor }}>{label}</span></td>
                        <td className="px-3 py-3 text-gray-300 text-xs">R$ {preco}</td>
                        <td className="px-3 py-3 text-white text-xs font-bold">{usuarios}</td>
                        <td className="px-3 py-3 text-xs font-bold" style={{ color: '#22C55E' }}>R$ {receita.toLocaleString('pt-BR')}</td>
                        <td className="px-3 py-3 text-xs" style={{ color: '#F59E0B' }}>R$ {custoApi.toFixed(2)}</td>
                        <td className="px-3 py-3 text-xs" style={{ color: '#EF4444' }}>R$ {custoInfra.toFixed(2)}</td>
                        <td className="px-3 py-3 text-xs font-bold" style={{ color: lucro > 0 ? '#22C55E' : '#EF4444' }}>R$ {lucro.toFixed(2)}</td>
                        <td className="px-3 py-3 text-xs font-bold" style={{ color: margem > 70 ? '#22C55E' : margem > 40 ? '#F59E0B' : '#EF4444' }}>{margem}%</td>
                      </tr>
                    )
                  })}
                  <tr style={{ borderTop: '2px solid rgba(212,175,55,0.3)', background: 'rgba(212,175,55,0.05)' }}>
                    <td className="px-3 py-3 text-xs font-black" style={{ color: '#D4AF37' }}>TOTAL</td>
                    <td className="px-3 py-3"/>
                    <td className="px-3 py-3 text-white text-xs font-black">{paidLawyers}</td>
                    <td className="px-3 py-3 text-xs font-black" style={{ color: '#22C55E' }}>R$ {mrr.toLocaleString('pt-BR')}</td>
                    <td className="px-3 py-3 text-xs font-black" style={{ color: '#F59E0B' }}>R$ {(paidLawyers * 0.44).toFixed(2)}</td>
                    <td className="px-3 py-3 text-xs font-black" style={{ color: '#EF4444' }}>R$ {(paidLawyers * 2.5).toFixed(2)}</td>
                    <td className="px-3 py-3 text-xs font-black" style={{ color: '#22C55E' }}>R$ {(mrr - paidLawyers * 0.44 - paidLawyers * 2.5).toFixed(2)}</td>
                    <td className="px-3 py-3 text-xs font-black" style={{ color: '#22C55E' }}>{mrr > 0 ? Math.round(((mrr - paidLawyers * 2.94) / mrr) * 100) : 0}%</td>
                  </tr>
                </tbody>
              </table>
            </GlassCard>

            <GlassCard intensity={0.3} style={{ padding: 24 }}>
              <h3 className="font-bold text-white mb-4">Distribuição por Plano</h3>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart
                  data={[
                    {
                      plano: 'Teste — 7 dias',
                      qtd: allLawyers.filter((l) => l.plan === 'trial').length,
                    },
                    {
                      plano: 'Autônomo',
                      qtd: allLawyers.filter((l) => l.plan === 'starter').length,
                    },
                    {
                      plano: 'Pequeno',
                      qtd: allLawyers.filter((l) => l.plan === 'plus').length,
                    },
                    {
                      plano: 'Médio',
                      qtd: allLawyers.filter((l) => l.plan === 'premium').length,
                    },
                    {
                      plano: 'Enterprise',
                      qtd: allLawyers.filter((l) => l.plan === 'enterprise').length,
                    },
                  ]}
                >
                  <XAxis
                    dataKey="plano"
                    stroke="#555"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis stroke="#555" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: 'rgba(20,18,10,0.95)',
                      border: '1px solid rgba(212,175,55,0.3)',
                      borderRadius: 12,
                    }}
                  />
                  <Bar dataKey="qtd" fill="#D4AF37" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </GlassCard>
          </motion.div>
        )}

        {/* CUSTO IA */}
        {tab === 'ia_custo' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-white text-lg">Monitoramento de custo IA</h2>
              <button
                type="button"
                className="btn-gold px-3 py-1.5 rounded-xl text-xs font-bold"
                disabled={iaCustoLoading}
                onClick={async () => {
                  setIaCustoLoading(true)
                  try {
                    const res = await fetch('/api/admin/ia-custo')
                    const data = await res.json()
                    if (res.ok) setIaCusto(data)
                  } finally {
                    setIaCustoLoading(false)
                  }
                }}
              >
                {iaCustoLoading ? 'Carregando…' : iaCusto ? 'Atualizar' : 'Carregar dados do mês'}
              </button>
            </div>
            {!iaCusto && !iaCustoLoading && (
              <GlassCard intensity={0.3} style={{ padding: 24 }}>
                <p className="text-sm text-gray-400">
                  Clique em “Carregar” para ver custo por ação/usuário/plano, alertas 70% e flags da petição híbrida.
                  Requer a migration <code className="text-xs">20261226_ia_custo_flags_ab.sql</code>.
                </p>
              </GlassCard>
            )}
            {iaCusto && (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                  <GlassCard intensity={0.5} style={{ padding: 16 }}>
                    <div className="text-[10px] text-gray-500">Custo mês (R$)</div>
                    <div className="text-xl font-black text-white">{iaCusto.custoMes}</div>
                  </GlassCard>
                  <GlassCard intensity={0.5} style={{ padding: 16 }}>
                    <div className="text-[10px] text-gray-500">Alertas ≥70% plano</div>
                    <div className="text-xl font-black" style={{ color: '#F59E0B' }}>
                      {(iaCusto.alertas70 || []).length}
                    </div>
                  </GlassCard>
                  <GlassCard intensity={0.5} style={{ padding: 16 }}>
                    <div className="text-[10px] text-gray-500">A/B — placar</div>
                    <div className="text-sm text-white">
                      A {iaCusto.ab?.placar?.A ?? 0} · B {iaCusto.ab?.placar?.B ?? 0} · = {iaCusto.ab?.placar?.iguais ?? 0}
                    </div>
                  </GlassCard>
                  <GlassCard intensity={0.5} style={{ padding: 16 }}>
                    <div className="text-[10px] text-gray-500">Custo médio A/B</div>
                    <div className="text-xs text-gray-300">
                      Atual R$ {iaCusto.ab?.custoMedioAtual ?? '—'} · Híbrida R$ {iaCusto.ab?.custoMedioHibrida ?? '—'}
                    </div>
                  </GlassCard>
                </div>

                <GlassCard intensity={0.3} style={{ padding: 20, marginBottom: 16 }}>
                  <h3 className="font-bold text-white mb-3 text-sm">Feature flags</h3>
                  {(iaCusto.featureFlags || []).map((f: any) => (
                    <div key={f.chave} className="flex items-center justify-between py-2 border-b border-white/5">
                      <div>
                        <div className="text-xs text-white font-mono">{f.chave}</div>
                        <div className="text-[10px] text-gray-500">{f.descricao}</div>
                      </div>
                      <button
                        type="button"
                        className="text-xs px-3 py-1 rounded-lg font-bold"
                        style={{
                          background: f.enabled ? 'rgba(34,197,94,0.15)' : 'rgba(255,255,255,0.06)',
                          color: f.enabled ? '#22C55E' : '#888',
                        }}
                        onClick={async () => {
                          const res = await fetch('/api/admin/ia-custo', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ chave: f.chave, enabled: !f.enabled }),
                          })
                          const body = await res.json().catch(() => ({}))
                          if (res.ok) {
                            setIaCusto((prev: any) => ({
                              ...prev,
                              featureFlags: (prev.featureFlags || []).map((x: any) =>
                                x.chave === f.chave ? { ...x, enabled: !f.enabled } : x,
                              ),
                            }))
                          } else if (body?.naoAtivar || body?.error) {
                            alert(String(body.error || 'Não ativar — gate de qualidade.'))
                          }
                        }}
                      >
                        {f.enabled ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  ))}
                  <p className="text-[10px] text-gray-500 mt-2">
                    Petição híbrida fica OFF até Fernando aprovar no modo comparação (super admin).
                  </p>
                </GlassCard>

                <div className="grid md:grid-cols-2 gap-4 mb-4">
                  <GlassCard intensity={0.3} style={{ padding: 16 }}>
                    <h3 className="text-xs font-bold text-gray-400 mb-2">Por ação</h3>
                    {Object.entries(iaCusto.porAcao || {}).map(([k, v]: any) => (
                      <div key={k} className="flex justify-between text-xs py-1">
                        <span className="text-gray-300">{k}</span>
                        <span className="text-white">R$ {Number(v.custo).toFixed(2)} · {v.chamadas}x</span>
                      </div>
                    ))}
                  </GlassCard>
                  <GlassCard intensity={0.3} style={{ padding: 16 }}>
                    <h3 className="text-xs font-bold text-gray-400 mb-2">Top usuários</h3>
                    {(iaCusto.porUsuario || []).slice(0, 12).map((u: any) => (
                      <div key={u.id} className="flex justify-between text-xs py-1">
                        <span className="text-gray-300 truncate max-w-[60%]">{u.nome} ({u.plan})</span>
                        <span className="text-white">R$ {u.custo}</span>
                      </div>
                    ))}
                  </GlassCard>
                </div>

                {(iaCusto.alertas70 || []).length > 0 && (
                  <GlassCard intensity={0.4} style={{ padding: 16, marginBottom: 16, border: '1px solid rgba(245,158,11,0.35)' }}>
                    <h3 className="text-xs font-bold mb-2" style={{ color: '#F59E0B' }}>Alertas ≥70% do preço do plano</h3>
                    {iaCusto.alertas70.map((a: any) => (
                      <div key={a.userId} className="text-xs text-gray-300 py-1">
                        {a.nome} · {a.plan} · R$ {a.custo} / R$ {a.limite} ({a.pct}%)
                      </div>
                    ))}
                  </GlassCard>
                )}

                <GlassCard intensity={0.3} style={{ padding: 16 }}>
                  <h3 className="text-xs font-bold text-gray-400 mb-2">Qualidade (regeneração/edição) por tipo</h3>
                  {Object.entries(iaCusto.qualidadePorTipo || {}).slice(0, 15).map(([k, v]: any) => (
                    <div key={k} className="text-xs text-gray-300 py-1 flex justify-between gap-2">
                      <span className="truncate">{k}</span>
                      <span>
                        n={v.total} · regen={v.regeneracoes} · edições IA={v.edicoes}
                        {v.hibrida ? ` · híbrida=${v.hibrida}` : ''}
                      </span>
                    </div>
                  ))}
                </GlassCard>
              </>
            )}
          </motion.div>
        )}

        {/* API CLAUDE */}
        {tab === 'api' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            {(iaUsage?.alertas_custo?.length ?? 0) > 0 && (
              <GlassCard intensity={0.5} style={{ padding: 16, marginBottom: 16, border: '1px solid rgba(239,68,68,0.35)' }}>
                <div className="flex items-start gap-2 mb-2">
                  <AlertCircle size={18} color="#EF4444" />
                  <span className="text-sm font-bold text-white">
                    Clientes com custo IA ≥ 70% do preço do plano — mês {iaUsage?.mes || 'atual'}
                  </span>
                </div>
                <ul className="text-xs text-gray-300 space-y-1 ml-6 list-disc">
                  {iaUsage!.alertas_custo!.map((a) => (
                    <li key={a.user_id}>
                      {labelOuTraco(a.nome)} ({labelPlanoAdmin(a.plan)}):{' '}
                      {fmtBrl(a.custo_brl)} / {fmtBrl(a.preco_plano_brl)} (
                      {fmtPct(a.percentual)})
                    </li>
                  ))}
                </ul>
              </GlassCard>
            )}

            <GlassCard gold intensity={0.5} style={{ padding: 20, marginBottom: 16 }}>
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-bold text-white mb-1">💳 Uso de IA (ia_usage)</div>
                  <div className="text-xs text-gray-400">Agregado do mês calendário · fonte /api/admin/ia-usage</div>
                </div>
                <a href="https://console.anthropic.com/settings/billing" target="_blank" rel="noopener noreferrer"
                  className="btn-gold px-4 py-2 rounded-xl text-sm font-bold">
                  Console Anthropic →
                </a>
              </div>
              {iaUsage?.aviso && (
                <p className="text-xs text-amber-400 mt-2">{iaUsage.aviso}</p>
              )}
            </GlassCard>

            <div className="grid grid-cols-3 gap-4 mb-6">
              {[
                {
                  label: 'Requisições (mês)',
                  value: iaUsage
                    ? fmtNum(
                        iaUsage.total_requisicoes ?? iaUsage.total_chamadas,
                      )
                    : '—',
                },
                {
                  label: 'Tokens in / out',
                  value: iaUsage
                    ? `${fmtTokensK(iaUsage.total_input_tokens)} / ${fmtTokensK(iaUsage.total_output_tokens)}`
                    : '—',
                },
                {
                  label: 'Custo estimado (R$)',
                  value: iaUsage ? fmtBrl(iaUsage.total_custo_brl) : '—',
                },
              ].map((s, i) => (
                <GlassCard key={i} intensity={0.8} style={{ padding: 24 }}>
                  <div className="text-2xl font-black text-white mb-1">{s.value}</div>
                  <div className="text-xs text-gray-400">{s.label}</div>
                </GlassCard>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
              {[
                { title: 'Por ação', rows: iaUsage?.por_acao || [], key: 'acao' as const },
                { title: 'Por usuário', rows: iaUsage?.por_usuario?.slice(0, 15) || [], key: 'nome' as const },
                { title: 'Por plano', rows: iaUsage?.por_plano || [], key: 'plan' as const },
              ].map((tbl) => (
                <GlassCard key={tbl.title} intensity={0.3} style={{ padding: 16 }}>
                  <h3 className="font-bold text-white text-sm mb-3">{tbl.title}</h3>
                  {tbl.rows.length === 0 ? (
                    <p className="text-xs text-gray-500">Sem dados no período.</p>
                  ) : (
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-gray-500 border-b border-white/5">
                          <th className="text-left py-1">{tbl.key}</th>
                          <th className="text-right py-1">R$</th>
                          <th className="text-right py-1">req</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tbl.rows.map((row, idx) => {
                          const labelRaw =
                            tbl.key === 'plan'
                              ? row.plan || row.plano
                              : tbl.key === 'nome'
                                ? row.nome
                                : row.acao
                          const label =
                            tbl.key === 'plan'
                              ? (() => {
                                  const raw = labelOuTraco(labelRaw, '')
                                  if (!raw) return 'Sem plano'
                                  const nice = labelPlanoAdmin(raw)
                                  return nice === '—' ? 'Sem plano' : nice
                                })()
                              : labelOuTraco(labelRaw)
                          const custoSafe = numSafe(row.custo_brl ?? row.custo, Number.NaN)
                          const reqSafe = numSafe(
                            row.requisicoes ?? row.chamadas,
                            Number.NaN,
                          )
                          return (
                            <tr key={idx} className="border-b border-white/[0.03]">
                              <td className="py-1.5 text-gray-300 truncate max-w-[130px]">{label}</td>
                              <td className="py-1.5 text-right text-amber-400">
                                {Number.isFinite(custoSafe) ? custoSafe.toFixed(2) : '—'}
                              </td>
                              <td className="py-1.5 text-right text-gray-400">
                                {Number.isFinite(reqSafe) ? reqSafe : '—'}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  )}
                </GlassCard>
              ))}
            </div>

            <GlassCard intensity={0.3} style={{ padding: 24 }}>
              <div className="flex items-center gap-2 mb-3">
                <Cpu size={18} color="#D4AF37" />
                <h3 className="font-bold text-white">Status da API</h3>
              </div>
              <div
                className="flex items-center gap-2 p-3 rounded-xl"
                style={{
                  background: 'rgba(34,197,94,0.1)',
                  border: '1px solid rgba(34,197,94,0.2)',
                }}
              >
                <CheckCircle size={16} color="#22C55E" />
                <span className="text-sm text-white">
                  API Claude operacional — modelo principal {MODELO_PRINCIPAL_LABEL}
                </span>
              </div>
              <p className="text-[10px] text-gray-500 mt-2">
                Legado (estimativa por docs): ${tokensCusto} USD · {totalDocs} documentos
              </p>
            </GlassCard>
          </motion.div>
        )}

        {/* SUPORTE */}
        {tab === 'suporte' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <div className="grid grid-cols-3 gap-4 mb-4">
              {[
                { label: 'Abertos', value: tickets.filter(t => t.status === 'open').length, color: '#3B82F6' },
                { label: 'Em andamento', value: tickets.filter(t => t.status === 'in_progress').length, color: '#F59E0B' },
                { label: 'Resolvidos', value: tickets.filter(t => t.status === 'closed').length, color: '#22C55E' },
              ].map((s, i) => (
                <GlassCard key={i} intensity={0.8} style={{ padding: 20 }}>
                  <div className="text-2xl font-black text-white mb-1">{s.value}</div>
                  <div className="text-xs text-gray-400">{s.label}</div>
                </GlassCard>
              ))}
            </div>
            <GlassCard intensity={0.2} style={{ padding: 0, overflow: 'hidden' }}>
              {tickets.length === 0 ? (
                <div className="text-center py-10 text-gray-500 text-sm">Nenhum ticket ainda</div>
              ) : (
                <ScrollFade orientation="horizontal" fadeSize={40}>
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                      {['Assunto', 'Advogado', 'Prioridade', 'Status', 'Data', 'Ações'].map(h => (
                        <th key={h} className="text-left px-4 py-3 text-xs font-bold" style={{ color: '#888' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tickets.map(t => {
                      const prioColors: Record<string, string> = { low: '#888', normal: '#3B82F6', high: '#F59E0B', urgent: '#EF4444' }
                      const statusColors: Record<string, string> = { open: '#3B82F6', in_progress: '#F59E0B', closed: '#22C55E' }
                      return (
                        <tr key={t.id} className="transition-all duration-200 hover:bg-[rgba(212,175,55,0.05)] hover:[box-shadow:inset_3px_0_0_rgba(212,175,55,0.5)]" style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                          <td className="px-4 py-3 text-white font-medium max-w-xs truncate">{t.title}</td>
                          <td className="px-4 py-3 text-gray-400 text-xs">{t.lawyer_name}<br/>{t.lawyer_email}</td>
                          <td className="px-4 py-3"><span className="text-[10px] px-2 py-1 rounded-full font-bold capitalize" style={{ background: `${prioColors[t.priority]}18`, color: prioColors[t.priority] }}>{t.priority}</span></td>
                          <td className="px-4 py-3">
                            <select value={t.status} onChange={e => mudarStatus(t.id, e.target.value)} className="text-[10px] px-2 py-1 rounded-lg" style={{ background: '#1A1A1A', color: statusColors[t.status], border: `1px solid ${statusColors[t.status]}44` }}>
                              <option value="open">Aberto</option>
                              <option value="in_progress">Em andamento</option>
                              <option value="closed">Resolvido</option>
                            </select>
                          </td>
                          <td className="px-4 py-3 text-gray-500 text-xs">{new Date(t.created_at).toLocaleDateString('pt-BR')}</td>
                          <td className="px-4 py-3">
                            <button onClick={() => { setSelectedTicket(t); setAdminReply(t.admin_reply || '') }} className="text-[10px] px-3 py-1.5 rounded-lg font-bold" style={{ background: 'rgba(212,175,55,0.15)', color: '#D4AF37' }}>
                              Responder
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                </ScrollFade>
              )}
            </GlassCard>

            {selectedTicket && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)' }} onClick={() => setSelectedTicket(null)}>
                <div className="w-full max-w-lg rounded-2xl p-6" style={{ background: isLight ? '#FFFFFF' : '#0A0A0A', border: '1px solid rgba(212,175,55,0.2)' }} onClick={e => e.stopPropagation()}>
                  <h2 className="text-lg font-bold text-white mb-1">{selectedTicket.title}</h2>
                  <p className="text-xs text-gray-500 mb-4">{selectedTicket.lawyer_name} · {selectedTicket.lawyer_email}</p>
                  <div className="p-3 rounded-xl mb-4" style={{ background: 'rgba(255,255,255,0.03)' }}>
                    <p className="text-sm text-gray-300">{selectedTicket.message}</p>
                  </div>
                  <div className="space-y-3">
                    <label className="block text-xs font-medium text-gray-400">Sua resposta</label>
                    <textarea value={adminReply} onChange={e => setAdminReply(e.target.value)} placeholder="Digite sua resposta..." className="input-glass w-full px-4 text-sm" style={{ height: 100, paddingTop: 12, resize: 'none' }} spellCheck={true} />
                    <div className="flex gap-2">
                      <button onClick={() => responderTicket(selectedTicket.id)} disabled={sendingReply || !adminReply.trim()} className="btn-gold flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold">
                        {sendingReply ? 'Enviando...' : 'Enviar Resposta'}
                      </button>
                      <button onClick={() => setSelectedTicket(null)} className="px-4 py-2.5 rounded-xl text-sm" style={{ border: '1px solid rgba(255,255,255,0.1)', color: '#888' }}>Cancelar</button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* SISTEMA */}
        {tab === 'oab_tabelas' && (
          <AdminOabTabelas isLight={isLight} />
        )}

        {tab === 'ab_qualidade' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <AdminAbRegressao isLight={isLight} />
          </motion.div>
        )}

        {tab === 'base_juridica' && (
          <AdminBaseJuridica isLight={isLight} />
        )}

        {tab === 'faq_chat' && (
          <AdminFaq isLight={isLight} />
        )}

        {tab === 'feedbacks' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <AdminFeedbacks isLight={isLight} />
          </motion.div>
        )}

        {tab === 'seguranca_juridica' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <AdminSegurancaJuridica isLight={isLight} />
          </motion.div>
        )}

        {tab === 'lgpd' && (
          <AdminLgpdStatus isLight={isLight} />
        )}

        {tab === 'seguranca_ops' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <AdminSegurancaOps isLight={isLight} />
          </motion.div>
        )}

        {tab === 'fila_modelos' && (
          <div className="max-w-4xl">
            <FilaCorrecaoPainel escopo="marple" isLight={isLight} />
          </div>
        )}

        {tab === 'crons' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <GlassCard intensity={0.5} style={{ padding: 24 }}>
              <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
                <div>
                  <h3 className="font-bold text-white flex items-center gap-2">
                    <Clock size={18} color="#D4AF37" /> Cron diário
                  </h3>
                  <p className="text-xs text-gray-500 mt-1">
                    Único agendamento Vercel (06:00 BRT). Rotas antigas seguem para disparo manual.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void carregarCrons()}
                    disabled={cronLoading}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-gray-300"
                    style={{ background: 'rgba(255,255,255,0.06)' }}
                  >
                    <RefreshCw size={14} className={cronLoading ? 'animate-spin' : ''} /> Atualizar
                  </button>
                  <button
                    type="button"
                    onClick={() => void rodarCronAgora('todas')}
                    disabled={Boolean(cronRodando)}
                    className="btn-gold flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs"
                  >
                    {cronRodando === 'todas' ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Play size={14} />
                    )}
                    Rodar todas
                  </button>
                </div>
              </div>
              {cronMigrationPendente && (
                <p className="text-xs mb-3" style={{ color: '#EAB308' }}>
                  Migration `20270105_CRONS` pendente — copie `_COPIAR_NO_SUPABASE_20270105_CRONS.sql` no Supabase.
                </p>
              )}
              {cronMsg && (
                <p className="text-xs mb-3 text-gray-400">{cronMsg}</p>
              )}
              <div className="space-y-2">
                {(cronTarefas.length
                  ? cronTarefas
                  : [
                      { id: 'armazenamento-lixeira', label: 'Lixeira armazenamento' },
                      { id: 'retencao-lgpd', label: 'Retenção LGPD' },
                      { id: 'lembretes-ativacao', label: 'Lembretes ativação' },
                      { id: 'cobranca-pix', label: 'Cobrança Pix' },
                      { id: 'intimacoes', label: 'Intimações DJEN' },
                      { id: 'alerta-custo-ia', label: 'Alerta custo IA' },
                      { id: 'monitor-fontes', label: 'Monitor de fontes' },
                      { id: 'varredura-modelos', label: 'Varredura modelos' },
                    ]
                ).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl"
                    style={{ background: 'rgba(255,255,255,0.02)' }}
                  >
                    <div>
                      <p className="text-sm text-white">{t.label}</p>
                      <p className="text-[11px] text-gray-500 font-mono">{t.id}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void rodarCronAgora(t.id)}
                      disabled={Boolean(cronRodando)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium"
                      style={{
                        background: 'rgba(212,175,55,0.15)',
                        color: '#D4AF37',
                      }}
                    >
                      {cronRodando === t.id ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Play size={13} />
                      )}
                      Rodar agora
                    </button>
                  </div>
                ))}
              </div>
            </GlassCard>

            <GlassCard intensity={0.5} style={{ padding: 24 }}>
              <h3 className="font-bold text-white mb-4">Últimas execuções</h3>
              {cronLoading && !cronExecucoes.length ? (
                <p className="text-sm text-gray-500 flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin" /> Carregando…
                </p>
              ) : !cronExecucoes.length ? (
                <p className="text-sm text-gray-500">Nenhuma execução registrada ainda.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="text-gray-500 border-b border-white/5">
                        <th className="py-2 pr-3 font-medium">Início</th>
                        <th className="py-2 pr-3 font-medium">Tarefa</th>
                        <th className="py-2 pr-3 font-medium">Status</th>
                        <th className="py-2 pr-3 font-medium">ms</th>
                        <th className="py-2 pr-3 font-medium">Origem</th>
                        <th className="py-2 font-medium">Erro</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cronExecucoes.map((e) => (
                        <tr key={e.id} className="border-b border-white/5 text-gray-300">
                          <td className="py-2 pr-3 whitespace-nowrap">
                            {new Date(e.inicio).toLocaleString('pt-BR', {
                              timeZone: 'America/Sao_Paulo',
                            })}
                          </td>
                          <td className="py-2 pr-3 font-mono">{e.tarefa}</td>
                          <td className="py-2 pr-3">
                            <span
                              style={{
                                color:
                                  e.status === 'ok'
                                    ? '#22C55E'
                                    : e.status === 'pulado'
                                      ? '#EAB308'
                                      : '#EF4444',
                              }}
                            >
                              {e.status}
                            </span>
                          </td>
                          <td className="py-2 pr-3">{e.duracao_ms}</td>
                          <td className="py-2 pr-3">{e.origem}</td>
                          <td className="py-2 text-gray-500 max-w-[220px] truncate">
                            {e.erro || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </GlassCard>
          </motion.div>
        )}

        {tab === 'sistema' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <div className="grid grid-cols-2 gap-4">
              <GlassCard intensity={0.5} style={{ padding: 24 }}>
                <h3 className="font-bold text-white mb-4">Status dos Serviços</h3>
                <div className="space-y-2">
                  {[
                    { name: 'Banco de Dados (Supabase)', ok: true as boolean | null },
                    { name: 'API Claude', ok: true as boolean | null },
                    {
                      name: 'Pagamentos: Pix (InfinitePay) e cartão (Asaas) — não ativo',
                      ok: null as boolean | null,
                    },
                    { name: 'Email (Resend)', ok: true as boolean | null },
                  ].map((s, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between p-2.5 rounded-lg gap-3"
                      style={{ background: 'rgba(255,255,255,0.02)' }}
                    >
                      <span className="text-sm text-gray-300">{s.name}</span>
                      {s.ok === true ? (
                        <CheckCircle size={16} color="#22C55E" className="flex-shrink-0" />
                      ) : s.ok === false ? (
                        <XCircle size={16} color="#EF4444" className="flex-shrink-0" />
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold flex-shrink-0" style={{ background: 'rgba(234,179,8,0.15)', color: '#EAB308' }}>
                          Não ativo
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </GlassCard>
              <GlassCard intensity={0.5} style={{ padding: 24 }}>
                <h3 className="font-bold text-white mb-4">Informações</h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Versão</span>
                    <span className="text-white">1.0.0</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Ambiente</span>
                    <span className="text-white">Produção</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Total usuários</span>
                    <span className="text-white">{totalLawyersReal}</span>
                  </div>
                </div>
              </GlassCard>
            </div>
          </motion.div>
        )}

        {tab === 'configuracao' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 max-w-2xl">
            <GlassCard intensity={0.5} style={{ padding: 28 }}>
              <h3 className="font-bold text-white mb-5 flex items-center gap-2"><Settings size={18} color="#D4AF37"/> Perfil do Administrador</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium mb-1.5" style={{ color: '#bbb' }}>Nome</label>
                  <input value={perfilForm.name} onChange={e => setPerfilForm(p => ({ ...p, name: e.target.value }))}
                    className="input-glass w-full px-4 text-sm" style={{ height: 46 }} spellCheck={true} />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5" style={{ color: '#bbb' }}>Email</label>
                  <input value={perfilForm.email} disabled className="input-glass w-full px-4 text-sm" style={{ height: 46, opacity: 0.5 }} spellCheck={true}/>
                </div>
                <button onClick={salvarPerfilAdmin} disabled={savingPerfil} className="btn-gold flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm">
                  {savingPerfil ? <><Loader2 size={15} className="animate-spin"/> Salvando...</> : savedPerfil ? <><Save size={15}/> Salvo!</> : 'Salvar Alterações'}
                </button>
              </div>
            </GlassCard>

            <GlassCard intensity={0.5} style={{ padding: 28 }}>
              <h3 className="font-bold text-white mb-5 flex items-center gap-2"><Lock size={18} color="#D4AF37"/> Segurança</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium mb-1.5" style={{ color: '#bbb' }}>Senha atual</label>
                  <input type="password" value={currentPwd} onChange={e => setCurrentPwd(e.target.value)} className="input-glass w-full px-4 text-sm" style={{ height: 46 }}/>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5" style={{ color: '#bbb' }}>Nova senha</label>
                  <input type="password" value={newPwd} onChange={e => setNewPwd(e.target.value)} className="input-glass w-full px-4 text-sm" style={{ height: 46 }}/>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5" style={{ color: '#bbb' }}>Confirmar nova senha</label>
                  <input type="password" value={confirmPwd} onChange={e => setConfirmPwd(e.target.value)} className="input-glass w-full px-4 text-sm" style={{ height: 46 }}/>
                </div>
                {pwdMsg && <p className="text-sm" style={{ color: pwdMsg.includes('sucesso') ? '#22C55E' : '#EF4444' }}>{pwdMsg}</p>}
                <button onClick={trocarSenhaAdmin} className="btn-gold flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm">
                  <Lock size={15}/> Alterar Senha
                </button>
              </div>
            </GlassCard>

            <GlassCard intensity={0.5} style={{ padding: 28 }}>
              <h3 className="font-bold text-white mb-5 flex items-center gap-2"><Key size={18} color="#D4AF37"/> Integrações do Sistema</h3>
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between p-3 rounded-xl" style={{ background: 'rgba(255,255,255,0.02)' }}>
                  <span className="text-gray-300">API Claude (Anthropic)</span>
                  <span className="text-[10px] px-2 py-1 rounded-full font-bold" style={{ background: 'rgba(34,197,94,0.15)', color: '#22C55E' }}>Conectado</span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl" style={{ background: 'rgba(255,255,255,0.02)' }}>
                  <span className="text-gray-300">Pix (InfinitePay)</span>
                  <span className="text-[10px] px-2 py-1 rounded-full font-bold" style={{ background: 'rgba(234,179,8,0.15)', color: '#EAB308' }}>Não ativo</span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl" style={{ background: 'rgba(255,255,255,0.02)' }}>
                  <span className="text-gray-300">Cartão (Asaas)</span>
                  <span className="text-[10px] px-2 py-1 rounded-full font-bold" style={{ background: 'rgba(234,179,8,0.15)', color: '#EAB308' }}>Não ativo</span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl" style={{ background: 'rgba(255,255,255,0.02)' }}>
                  <span className="text-gray-300">Supabase (Banco de Dados)</span>
                  <span className="text-[10px] px-2 py-1 rounded-full font-bold" style={{ background: 'rgba(34,197,94,0.15)', color: '#22C55E' }}>Conectado</span>
                </div>
              </div>
              <p className="text-[11px] text-gray-500 mt-4">As chaves de API são gerenciadas via variáveis de ambiente no Vercel por segurança.</p>
            </GlassCard>
          </motion.div>
        )}

        {tab === 'assinaturas' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
              {[
                {
                  plano: 'trial' as const,
                  label: 'Teste — 7 dias',
                  preco: 0,
                  cor: '#EAB308',
                },
                ...PLANOS_ADMIN_UI,
              ].map(({ plano, label, cor, preco }) => {
                const users = allLawyers.filter((l) => l.plan === plano).length
                const receita = users * preco
                const custo = users * preco * 0.03
                const lucro = receita - custo
                return (
                  <GlassCard key={plano} intensity={0.8} style={{ padding: 20 }}>
                    <div className="flex items-center justify-between mb-3 gap-2">
                      <span className="text-xs font-bold px-2 py-1 rounded-full" style={{ background: `${cor}18`, color: cor }}>{label}</span>
                      <span className="text-2xl font-black text-white">{users}</span>
                    </div>
                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between"><span className="text-gray-500">Preço</span><span className="text-gray-300">{preco > 0 ? `R$ ${preco}` : '—'}</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">Receita</span><span style={{ color: '#22C55E' }}>R$ {receita}</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">Custo</span><span style={{ color: '#EF4444' }}>R$ {custo.toFixed(2)}</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">Lucro</span><span style={{ color: '#D4AF37' }}>R$ {lucro.toFixed(2)}</span></div>
                    </div>
                  </GlassCard>
                )
              })}
            </div>
          </motion.div>
        )}

        {tab === 'consumo' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">Consumo de cotas</h2>
                <p className="text-xs text-gray-500">
                  Período {consumoAdmin?.periodo || 'carregando…'}
                </p>
              </div>
              <button
                type="button"
                className="text-xs px-3 py-2 rounded-xl font-semibold"
                style={{ background: 'rgba(212,175,55,0.15)', color: '#D4AF37' }}
                onClick={async () => {
                  const res = await fetch('/api/admin/consumo')
                  if (res.ok) setConsumoAdmin(await res.json())
                }}
              >
                Atualizar
              </button>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <GlassCard intensity={0.8} style={{ padding: 20 }}>
                <div className="text-2xl font-black text-white">{consumoAdmin?.total ?? '—'}</div>
                <div className="text-xs text-gray-500">Usuários</div>
              </GlassCard>
              <GlassCard intensity={0.8} style={{ padding: 20 }}>
                <div className="text-2xl font-black" style={{ color: '#F59E0B' }}>
                  {consumoAdmin?.pertoDoLimite ?? '—'}
                </div>
                <div className="text-xs text-gray-500">Perto do limite (≥80%)</div>
              </GlassCard>
              <GlassCard intensity={0.8} style={{ padding: 20 }}>
                <div className="text-2xl font-black" style={{ color: '#3B82F6' }}>
                  {consumoAdmin?.porEscritorio?.length ?? '—'}
                </div>
                <div className="text-xs text-gray-500">Escritórios com uso</div>
              </GlassCard>
            </div>

            <GlassCard intensity={0.8} style={{ padding: 20 }}>
              <h3 className="text-sm font-bold text-white mb-3">Alertas (≥80%)</h3>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {(consumoAdmin?.alertas || []).length === 0 && (
                  <p className="text-xs text-gray-500">
                    {consumoAdmin ? 'Nenhum alerta no período.' : 'Carregando consumo…'}
                  </p>
                )}
                {(consumoAdmin?.alertas || []).map((u: {
                  userId: string
                  name?: string | null
                  email?: string | null
                  planNome?: string
                  isContaInterna?: boolean
                  peticoes?: { usado?: number; limite?: number; pct?: number }
                  mensagens?: { usado?: number; limite?: number }
                }) => (
                  <div
                    key={u.userId}
                    className="flex items-center justify-between text-xs py-2 border-b border-white/5"
                  >
                    <div>
                      <div className="text-white font-semibold flex items-center gap-2">
                        {u.name || u.email || '—'}
                        {u.isContaInterna ? (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold" style={{ background: 'rgba(99,102,241,0.2)', color: '#A5B4FC' }}>
                            interna
                          </span>
                        ) : null}
                      </div>
                      <div className="text-gray-500">
                        {labelPlanoAdmin(u.planNome)} · petições{' '}
                        {fmtNum(u.peticoes?.usado)}/{fmtNum(u.peticoes?.limite)} (
                        {fmtPct(u.peticoes?.pct)}) · msgs{' '}
                        {fmtNum(u.mensagens?.usado)}/{fmtNum(u.mensagens?.limite)}
                      </div>
                    </div>
                    <span className="text-[10px] px-2 py-1 rounded-full" style={{ background: 'rgba(245,158,11,0.15)', color: '#F59E0B' }}>
                      perto
                    </span>
                  </div>
                ))}
              </div>
            </GlassCard>

            <GlassCard intensity={0.8} style={{ padding: 20 }}>
              <h3 className="text-sm font-bold text-white mb-3">Pacotes comprados (amostra)</h3>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {(consumoAdmin?.usuarios || [])
                  .filter((u: any) => (u.pacotes || []).length > 0)
                  .slice(0, 40)
                  .map((u: any) => (
                    <div key={u.userId} className="text-xs py-2 border-b border-white/5">
                      <div className="text-white font-semibold">{u.name || u.email}</div>
                      <div className="text-gray-500">
                        {(u.pacotes || [])
                          .map(
                            (p: any) =>
                              `${p.pacote_id} (${p.quantidade_restante}/${p.quantidade} rest.)`,
                          )
                          .join(' · ')}
                      </div>
                    </div>
                  ))}
                {(consumoAdmin?.usuarios || []).every(
                  (u: any) => !(u.pacotes || []).length,
                ) && (
                  <p className="text-xs text-gray-500">Nenhum pacote avulso registrado.</p>
                )}
              </div>
            </GlassCard>
          </motion.div>
        )}

        {tab === 'documentos_admin' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            <div className="grid grid-cols-3 gap-4 mb-4">
              {[
                { label: 'Total', value: totalDocs, color: '#D4AF37' },
                { label: 'Hoje', value: docsHoje, color: '#22C55E' },
                { label: 'Este Mês', value: docsMes, color: '#3B82F6' },
              ].map(({ label, value, color }) => (
                <GlassCard key={label} intensity={0.8} style={{ padding: 20 }}>
                  <div className="text-2xl font-black mb-1" style={{ color }}>{value}</div>
                  <div className="text-xs text-gray-500">{label}</div>
                </GlassCard>
              ))}
            </div>
            <select value={periodoTabela} onChange={e => setPeriodoTabela(e.target.value as 'dia' | 'semana' | 'mes' | 'ano' | 'todos')} className="input-glass px-3 text-xs mb-4" style={{ height: 40 }}>
              <option value="todos">Todos os períodos</option>
              <option value="dia">Hoje</option>
              <option value="semana">Esta semana</option>
              <option value="mes">Este mês</option>
              <option value="ano">Este ano</option>
            </select>
            <GlassCard intensity={0.2} style={{ padding: 0, overflow: 'hidden' }}>
              <ScrollFade orientation="horizontal" fadeSize={40}>
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                      {['Documento', 'Advogado', 'Tipo', 'Data', 'Custo API'].map(h => (
                        <th key={h} className="text-left px-4 py-3 text-xs font-bold" style={{ color: '#888' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDocs.map(d => {
                      const adv = allLawyers.find(l => l.id === d.lawyer_id)
                      return (
                        <tr key={d.id} className="transition-all duration-200 hover:bg-[rgba(212,175,55,0.05)] hover:[box-shadow:inset_3px_0_0_rgba(212,175,55,0.5)]" style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                          <td className="px-4 py-3 text-white text-xs font-medium max-w-xs truncate">{d.title || 'Petição'}</td>
                          <td className="px-4 py-3 text-gray-400 text-xs">{adv?.name || '—'}</td>
                          <td className="px-4 py-3 text-xs text-gray-500">{d.agent_type || '—'}</td>
                          <td className="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">{new Date(d.created_at).toLocaleDateString('pt-BR')}</td>
                          <td className="px-4 py-3 text-xs" style={{ color: '#F59E0B' }}>R$ 0,44</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </ScrollFade>
            </GlassCard>
          </motion.div>
        )}

        {tab === 'alertas' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-2 h-2 rounded-full animate-pulse" style={{ background: alertas.length > 0 ? '#EF4444' : '#22C55E' }}/>
              <span className="text-sm font-bold text-white">{alertas.length > 0 ? `${alertas.length} alertas ativos` : 'Tudo funcionando normalmente ✅'}</span>
            </div>
            {alertas.length === 0 ? (
              <GlassCard intensity={0.3} style={{ padding: 32 }}>
                <div className="text-center">
                  <div className="text-4xl mb-3">✅</div>
                  <p className="text-white font-bold mb-1">Nenhum alerta</p>
                  <p className="text-gray-400 text-sm">Todos os indicadores estão dentro do esperado</p>
                </div>
              </GlassCard>
            ) : alertas.map((alerta, i) => (
              <GlassCard key={i} intensity={0.5} style={{ padding: 16 }}>
                <p className="text-sm text-white">{alerta}</p>
                <p className="text-[10px] text-gray-500 mt-1">{new Date().toLocaleString('pt-BR')}</p>
              </GlassCard>
            ))}
          </motion.div>
        )}

        {tab === 'lembretes' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              {[
                { label: 'Total enviados', value: emailLembretes.length, color: '#D4AF37' },
                {
                  label: 'Taxa abertura',
                  value: `${
                    emailLembretes.length
                      ? Math.round(
                          (emailLembretes.filter((e) => e.aberto_em).length / emailLembretes.length) *
                            100
                        )
                      : 0
                  }%`,
                  color: '#22C55E',
                },
                {
                  label: 'Taxa clique',
                  value: `${
                    emailLembretes.length
                      ? Math.round(
                          (emailLembretes.filter((e) => e.clicado_em).length / emailLembretes.length) *
                            100
                        )
                      : 0
                  }%`,
                  color: '#3B82F6',
                },
                {
                  label: 'Ativaram depois',
                  value: metricasLembretes.reduce((s, m) => s + m.ativaram, 0),
                  color: '#A855F7',
                },
              ].map(({ label, value, color }) => (
                <GlassCard key={label} intensity={0.8} style={{ padding: 20 }}>
                  <div className="text-2xl font-black mb-1" style={{ color }}>
                    {value}
                  </div>
                  <div className="text-xs text-gray-400">{label}</div>
                </GlassCard>
              ))}
            </div>

            <GlassCard intensity={0.3} style={{ padding: 24, marginBottom: 16 }}>
              <h3 className="font-bold text-white mb-4">Por tipo</h3>
              <div className="space-y-3">
                {metricasLembretes.map((m) => (
                  <div
                    key={m.tipo}
                    className="flex flex-wrap items-center gap-3 p-3 rounded-xl"
                    style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}
                  >
                    <div className="flex-1 min-w-[140px] text-sm font-medium text-white">{m.label}</div>
                    <div className="text-xs text-gray-400">
                      <span className="text-white font-bold">{m.enviados}</span> envios
                    </div>
                    <div className="text-xs" style={{ color: '#22C55E' }}>
                      {m.taxaAbertura}% abert.
                    </div>
                    <div className="text-xs" style={{ color: '#3B82F6' }}>
                      {m.taxaClique}% clique
                    </div>
                    <div className="text-xs" style={{ color: '#A855F7' }}>
                      {m.ativaram} ativaram
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>

            <GlassCard gold intensity={0.4} style={{ padding: 20, marginBottom: 16 }}>
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <div className="font-bold text-white mb-1">Dry-run de hoje</div>
                  <div className="text-xs text-gray-400">
                    Lista quem receberia cada e-mail hoje — sem enviar
                  </div>
                </div>
                <button
                  type="button"
                  onClick={rodarDryRunLembretes}
                  disabled={dryRunBusy}
                  className="btn-gold px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2"
                >
                  {dryRunBusy ? <Loader2 size={14} className="animate-spin" /> : null}
                  Rodar dry-run
                </button>
              </div>
              {dryRunResult && (
                <pre
                  className="mt-4 p-3 rounded-xl text-[11px] overflow-auto max-h-64"
                  style={{ background: 'rgba(0,0,0,0.35)', color: '#ccc' }}
                >
                  {JSON.stringify(dryRunResult, null, 2)}
                </pre>
              )}
            </GlassCard>
          </motion.div>
        )}

        {tab === 'newsletter' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
              {[
                { label: 'Inscritos totais', value: newsletterSubs.length, color: '#D4AF37' },
                { label: 'Inscritos ativos', value: newsletterSubs.filter(s => s.ativo).length, color: '#22C55E' },
                { label: 'Newsletters enviadas', value: newsletterEnvios.length, color: '#3B82F6' },
              ].map(({ label, value, color }) => (
                <GlassCard key={label} intensity={0.8} style={{ padding: 20 }}>
                  <div className="text-2xl font-black mb-1" style={{ color }}>{value}</div>
                  <div className="text-xs text-gray-400">{label}</div>
                </GlassCard>
              ))}
            </div>

            <GlassCard gold intensity={0.4} style={{ padding: 20, marginBottom: 16 }}>
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <div className="font-bold text-white mb-1 flex items-center gap-2">
                    <Mail size={16} color="#D4AF37" /> Compor newsletter
                  </div>
                  <div className="text-xs text-gray-400">
                    Redija e dispare newsletters pelo editor com geração por IA
                  </div>
                </div>
                <Link href="/newsletter" className="btn-gold px-4 py-2 rounded-xl text-sm font-bold">
                  Abrir editor
                </Link>
              </div>
            </GlassCard>

            <GlassCard intensity={0.3} style={{ padding: 24 }}>
              <h3 className="font-bold text-white mb-4">Últimos envios</h3>
              {newsletterEnvios.length === 0 ? (
                <div className="text-center py-8 text-gray-500 text-sm">Nenhuma newsletter enviada ainda</div>
              ) : (
                <div className="space-y-2">
                  {newsletterEnvios.map((e, i) => (
                    <div
                      key={e.id || i}
                      className="flex items-center gap-3 p-3 rounded-xl"
                      style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-white truncate">{e.assunto}</div>
                        <div className="text-[10px] text-gray-500">
                          {new Date(e.created_at).toLocaleString('pt-BR')}
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="text-sm font-bold" style={{ color: '#22C55E' }}>{e.total_enviados || 0}</div>
                        <div className="text-[10px] text-gray-500">enviados</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>
          </motion.div>
        )}

        {tab === 'logs' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <GlassCard intensity={0.2} style={{ padding: 0, overflow: 'hidden' }}>
              {logs.length === 0 ? (
                <div className="text-center py-10 text-gray-500 text-sm">Nenhum log ainda</div>
              ) : (
                <ScrollFade orientation="horizontal" fadeSize={40}>
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                      {['Data/Hora', 'Advogado', 'Ação', 'Recurso', 'Detalhes'].map(h => (
                        <th key={h} className="text-left px-4 py-3 text-xs font-bold" style={{ color: '#888' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map(l => {
                      const actionColors: Record<string, string> = {
                        LOGIN: '#22C55E',
                        GERAR_PETICAO: '#D4AF37',
                        EXCLUIR_CLIENTE: '#EF4444',
                        EXCLUIR_DOCUMENTO: '#EF4444',
                        ALTERAR_PLANO: '#A855F7',
                        CADASTRAR_CLIENTE: '#D4AF37',
                      }
                      const detailsObj =
                        l.details && typeof l.details === 'object' ? (l.details as Record<string, unknown>) : null
                      const pessoa =
                        (typeof detailsObj?.lawyer_email === 'string' && detailsObj.lawyer_email) ||
                        (typeof detailsObj?.email === 'string' && detailsObj.email) ||
                        (typeof detailsObj?.user_email === 'string' && detailsObj.user_email) ||
                        (typeof l.lawyer_email === 'string' && l.lawyer_email) ||
                        null
                      const nomePessoa =
                        (typeof detailsObj?.user_name === 'string' && detailsObj.user_name) ||
                        (typeof detailsObj?.lawyer_name === 'string' && detailsObj.lawyer_name) ||
                        (typeof detailsObj?.name === 'string' && detailsObj.name) ||
                        null
                      const advogadoMatch = allLawyers.find(
                        (a) => a.id === l.lawyer_id || (pessoa && a.email === pessoa),
                      )
                      const rotuloUsuario =
                        advogadoMatch?.name ||
                        nomePessoa ||
                        (pessoa ? String(pessoa).split('@')[0] : null) ||
                        l.lawyer_name ||
                        '—'
                      const expandido = logExpandido === l.id
                      const payloadTxt = l.details ? JSON.stringify(l.details, null, 2) : ''
                      return (
                        <tr key={l.id} className="transition-all duration-200 hover:bg-[rgba(212,175,55,0.05)] hover:[box-shadow:inset_3px_0_0_rgba(212,175,55,0.5)]" style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                          <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap align-top">
                            {new Date(l.created_at).toLocaleString('pt-BR')}
                          </td>
                          <td className="px-4 py-3 text-xs text-gray-300 align-top">
                            <div className="font-medium">{rotuloUsuario}</div>
                            {pessoa && (
                              <div className="text-[10px] text-gray-500 truncate max-w-[160px]">{pessoa}</div>
                            )}
                          </td>
                          <td className="px-4 py-3 align-top">
                            <span className="text-[10px] px-2 py-1 rounded-full font-bold" style={{ background: `${actionColors[l.action] || '#888'}18`, color: actionColors[l.action] || '#888' }}>
                              {l.action}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-gray-400 align-top">{l.resource || '—'}</td>
                          <td className="px-4 py-3 text-xs text-gray-500 max-w-md align-top">
                            {!payloadTxt ? (
                              '—'
                            ) : (
                              <div>
                                <pre
                                  className={`whitespace-pre-wrap break-all font-mono text-[10px] leading-relaxed ${expandido ? '' : 'line-clamp-2'}`}
                                  style={{ color: '#9ca3af' }}
                                >
                                  {payloadTxt}
                                </pre>
                                {payloadTxt.length > 80 && (
                                  <button
                                    type="button"
                                    className="mt-1 inline-flex items-center gap-0.5 text-[10px] font-bold"
                                    style={{ color: '#D4AF37' }}
                                    onClick={() =>
                                      setLogExpandido((cur) => (cur === l.id ? null : l.id))
                                    }
                                  >
                                    {expandido ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                    {expandido ? 'Recolher' : 'Expandir'}
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                </ScrollFade>
              )}
            </GlassCard>
          </motion.div>
        )}
        </div>
      </div>
    </div>
  )
}
