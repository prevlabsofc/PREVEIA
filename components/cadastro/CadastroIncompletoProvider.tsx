'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { usePathname } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import {
  calcularProgressoCadastro,
  type ProgressoCadastro,
} from '@/lib/cadastro-progresso'
import {
  consumirCadastroRecemCompleto,
  deveAbrirModalCadastro,
  limparSnoozeModalCadastro,
} from '@/lib/cadastro-incompleto'
import { criarEscritorioParaDono } from '@/lib/criar-escritorio'
import { avaliarFazParteDeEquipe } from '@/lib/equipe'
import { showToast } from '@/lib/ui/toast'
import { useOfficeScopeOptional } from '@/components/office/OfficeProvider'
import { CadastroIncompletoModal } from '@/components/cadastro/CadastroIncompletoModal'
import { OFFICE_STORAGE_KEY } from '@/lib/office-scope'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type CadastroIncompletoContextValue = {
  loading: boolean
  progresso: ProgressoCadastro | null
  completo: boolean
  /** Modal de cadastro mínimo aberto (tour não deve sobrepor). */
  modalAberto: boolean
  refresh: () => Promise<ProgressoCadastro | null>
  /** Abre o modal (forçar=true ignora snooze/sessão — ex.: gerar petição). */
  abrirModal: (opts?: { forcar?: boolean }) => void
  fecharModal: () => void
  atuarSemEscritorio: () => Promise<boolean>
  /** false quando o usuário já faz parte de uma equipe real. */
  podeAtuarSemEscritorio: boolean
  officeNomeEquipe: string | null
}

const CadastroIncompletoContext = createContext<CadastroIncompletoContextValue | null>(
  null,
)

const PROGRESSO_VAZIO: ProgressoCadastro = {
  percent: 0,
  pendentes: [
    {
      id: 'nome_advogado',
      label: 'Nome completo do advogado',
      href: '/institucional?tab=advogado&campo=name',
    },
  ],
  completo: false,
}

export function useCadastroIncompleto(): CadastroIncompletoContextValue {
  const ctx = useContext(CadastroIncompletoContext)
  if (!ctx) {
    return {
      loading: false,
      progresso: null,
      completo: true,
      modalAberto: false,
      refresh: async () => null,
      abrirModal: () => {},
      fecharModal: () => {},
      atuarSemEscritorio: async () => false,
      podeAtuarSemEscritorio: true,
      officeNomeEquipe: null,
    }
  }
  return ctx
}

export function CadastroIncompletoProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const officeScope = useOfficeScopeOptional()
  const [loading, setLoading] = useState(true)
  const [progresso, setProgresso] = useState<ProgressoCadastro | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [isLight, setIsLight] = useState(false)
  const [podeAtuarSemEscritorio, setPodeAtuarSemEscritorio] = useState(true)
  const [officeNomeEquipe, setOfficeNomeEquipe] = useState<string | null>(null)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const refresh = useCallback(async (): Promise<ProgressoCadastro | null> => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      setProgresso(null)
      setLoading(false)
      return null
    }

    const { data: lawyer } = await supabase
      .from('lawyers')
      .select('*')
      .eq('id', user.id)
      .maybeSingle()

    if (!lawyer) {
      setProgresso(PROGRESSO_VAZIO)
      setLoading(false)
      return PROGRESSO_VAZIO
    }

    // Auto-seleção silenciosa: membership existe mas office_id nulo/inativo
    let officeId = (lawyer.office_id as string | null) || null
    let office: Record<string, unknown> | null = null

    if (officeId) {
      const { data: of } = await supabase
        .from('offices')
        .select('*')
        .eq('id', officeId)
        .maybeSingle()
      office = (of as Record<string, unknown>) || null
      if (!office || (office as { is_active?: boolean }).is_active === false) {
        officeId = null
        office = null
      }
    }

    if (!officeId) {
      const { data: mem } = await supabase
        .from('office_members')
        .select('office_id')
        .eq('lawyer_id', user.id)
        .limit(20)

      const memIds = (mem || []).map((m) => m.office_id as string).filter(Boolean)
      if (memIds.length) {
        const { data: offices } = await supabase
          .from('offices')
          .select('*')
          .in('id', memIds)
        const ativos = ((offices as Record<string, unknown>[]) || []).filter(
          (o) => (o as { is_active?: boolean }).is_active !== false,
        )
        const primeiro = ativos[0]
        if (primeiro?.id) {
          officeId = String(primeiro.id)
          office = primeiro
          const patch: { office_id: string; office_name?: string } = {
            office_id: officeId,
          }
          if (primeiro.nome) patch.office_name = String(primeiro.nome)
          const { error } = await supabase.from('lawyers').update(patch).eq('id', user.id)
          if (!error) {
            try {
              localStorage.setItem(OFFICE_STORAGE_KEY, officeId)
            } catch {
              /* ignore */
            }
            void officeScope?.refreshOffices()
          }
        }
      }
    }

    const [{ data: oabs }, equipe] = await Promise.all([
      supabase
        .from('lawyer_oabs')
        .select('numero, uf, is_principal, tipo')
        .eq('lawyer_id', user.id),
      avaliarFazParteDeEquipe(supabase, user.id),
    ])

    setPodeAtuarSemEscritorio(!equipe.fazParte)
    setOfficeNomeEquipe(equipe.officeNome)

    // Membro de equipe: progresso considera nome do escritório da equipe (nunca autônomo).
    const lawyerForProg = { ...(lawyer as Record<string, unknown>) }
    const officeForProg = office ? { ...office } : null
    if (equipe.fazParte) {
      lawyerForProg.atuo_sem_sociedade = false
      if (equipe.officeNome) {
        lawyerForProg.office_name = equipe.officeNome
        if (officeForProg) officeForProg.nome = equipe.officeNome
      }
    }

    const prog = calcularProgressoCadastro({
      lawyer: lawyerForProg,
      office: officeForProg,
      oabs: oabs || [],
    })
    setProgresso(prog)
    setLoading(false)
    return prog
  }, [officeScope])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (consumirCadastroRecemCompleto()) {
      showToast('Cadastro completo!', 'ok')
      limparSnoozeModalCadastro()
    }
  }, [pathname])

  useEffect(() => {
    if (loading || !progresso || progresso.completo) return
    if (!deveAbrirModalCadastro({ completo: false, pathname })) return
    // Ao entrar no sistema ou abrir IA Geral
    const naHome = pathname === '/dashboard' || pathname === '/ia'
    if (!naHome) return
    setModalOpen(true)
  }, [loading, progresso, pathname])

  const abrirModal = useCallback(
    (opts?: { forcar?: boolean }) => {
      // forçar: abre mesmo após snooze/sessão (ex.: gerar petição).
      // O modal só renderiza se o progresso ainda estiver incompleto.
      if (opts?.forcar) {
        setModalOpen(true)
        return
      }
      if (!progresso || progresso.completo) return
      if (!deveAbrirModalCadastro({ completo: false, pathname })) return
      setModalOpen(true)
    },
    [pathname, progresso],
  )

  const fecharModal = useCallback(() => setModalOpen(false), [])

  const atuarSemEscritorio = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return false

    const equipe = await avaliarFazParteDeEquipe(supabase, user.id)
    if (equipe.fazParte) {
      showToast('Você já faz parte de um escritório com equipe.', 'erro')
      setPodeAtuarSemEscritorio(false)
      setOfficeNomeEquipe(equipe.officeNome)
      return false
    }

    const { data: me } = await supabase
      .from('lawyers')
      .select('id, name, email, office_name, logo_url, phone, whatsapp, cep, cidade, estado, endereco')
      .eq('id', user.id)
      .maybeSingle()
    if (!me) return false

    const nomeAdv = String(me.name || '').trim() || 'Advogado'
    const { officeId, error } = await criarEscritorioParaDono(
      supabase,
      {
        ...me,
        office_name: nomeAdv,
        name: nomeAdv,
      },
      {
        tipo_atuacao: 'autonomo',
        onboarding_escritorio_concluido: true,
      },
    )
    if (error || !officeId) {
      showToast(error || 'Não foi possível criar o escritório individual.', 'erro')
      return false
    }

    {
      const upd = await supabase
        .from('lawyers')
        .update({ atuo_sem_sociedade: true, office_name: nomeAdv })
        .eq('id', user.id)
      if (upd.error && /atuo_sem_sociedade/i.test(upd.error.message || '')) {
        await supabase
          .from('lawyers')
          .update({ office_name: nomeAdv })
          .eq('id', user.id)
      }
    }

    await supabase
      .from('offices')
      .update({
        tipo_atuacao: 'autonomo',
        nome: nomeAdv,
        onboarding_escritorio_concluido: true,
      })
      .eq('id', officeId)

    try {
      localStorage.setItem(OFFICE_STORAGE_KEY, officeId)
    } catch {
      /* ignore */
    }
    await officeScope?.refreshOffices()
    await refresh()
    showToast('Escritório individual criado.', 'ok')
    return true
  }, [officeScope, refresh])

  const value = useMemo<CadastroIncompletoContextValue>(
    () => ({
      loading,
      progresso,
      completo: Boolean(progresso?.completo),
      modalAberto: modalOpen,
      refresh,
      abrirModal,
      fecharModal,
      atuarSemEscritorio,
      podeAtuarSemEscritorio,
      officeNomeEquipe,
    }),
    [
      loading,
      progresso,
      modalOpen,
      refresh,
      abrirModal,
      fecharModal,
      atuarSemEscritorio,
      podeAtuarSemEscritorio,
      officeNomeEquipe,
    ],
  )

  return (
    <CadastroIncompletoContext.Provider value={value}>
      {children}
      {progresso && !progresso.completo ? (
        <CadastroIncompletoModal
          open={modalOpen}
          onClose={fecharModal}
          progresso={progresso}
          isLight={isLight}
          returnTo={pathname}
        />
      ) : null}
    </CadastroIncompletoContext.Provider>
  )
}
