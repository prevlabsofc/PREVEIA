'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { usePathname } from 'next/navigation'
import { createClientComponentClient } from '@/lib/supabase/client'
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
import { salvarEscritorioRpc } from '@/lib/salvar-escritorio'
import { showToast } from '@/lib/ui/toast'
import { useOfficeScopeOptional } from '@/components/office/OfficeProvider'
import { useLawyerProfile } from '@/components/perfil/LawyerProfileProvider'
import { useLawyerOabs } from '@/components/perfil/LawyerOabsProvider'
import { CadastroIncompletoModal } from '@/components/cadastro/CadastroIncompletoModal'
import { OFFICE_STORAGE_KEY } from '@/lib/office-scope'
import { OFFICES_SELECT_SAFE } from '@/lib/offices-select'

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

const CADASTRO_STALE_MS = 5 * 60 * 1000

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
  const supabase = createClientComponentClient()
  const officeScope = useOfficeScopeOptional()
  const officeScopeRef = useRef(officeScope)
  officeScopeRef.current = officeScope

  const { lawyer, loading: profileLoading, patchLawyer, refreshLawyer } =
    useLawyerProfile()
  const { oabs, loading: oabsLoading, refreshOabs } = useLawyerOabs()

  const [loading, setLoading] = useState(true)
  const [progresso, setProgresso] = useState<ProgressoCadastro | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [isLight, setIsLight] = useState(false)
  const [podeAtuarSemEscritorio, setPodeAtuarSemEscritorio] = useState(true)
  const [officeNomeEquipe, setOfficeNomeEquipe] = useState<string | null>(null)
  const [officeRow, setOfficeRow] = useState<Record<string, unknown> | null>(null)

  const fetchedAt = useRef(0)
  const syncingOfficeRef = useRef(false)
  const lawyerIdRef = useRef<string | null>(null)
  const inflight = useRef<Promise<ProgressoCadastro | null> | null>(null)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const computeProgresso = useCallback(
    (
      lawyerRow: Record<string, unknown>,
      office: Record<string, unknown> | null,
      oabList: typeof oabs,
      equipe: { fazParte: boolean; officeNome: string | null },
    ) => {
      setPodeAtuarSemEscritorio(!equipe.fazParte)
      setOfficeNomeEquipe(equipe.officeNome)

      const lawyerForProg = { ...lawyerRow }
      const officeForProg = office ? { ...office } : null
      if (equipe.fazParte) {
        lawyerForProg.atuo_sem_sociedade = false
        if (equipe.officeNome) {
          lawyerForProg.office_name = equipe.officeNome
          if (officeForProg) officeForProg.nome = equipe.officeNome
        }
      }

      return calcularProgressoCadastro({
        lawyer: lawyerForProg,
        office: officeForProg,
        oabs: oabList || [],
      })
    },
    [],
  )

  const refresh = useCallback(
    async (force = false): Promise<ProgressoCadastro | null> => {
      if (profileLoading || oabsLoading) {
        return progresso
      }

      if (!lawyer?.id) {
        setProgresso(null)
        setLoading(false)
        return null
      }

      const now = Date.now()
      if (
        !force &&
        lawyerIdRef.current === lawyer.id &&
        fetchedAt.current > 0 &&
        now - fetchedAt.current < CADASTRO_STALE_MS &&
        progresso
      ) {
        setLoading(false)
        return progresso
      }

      if (inflight.current) return inflight.current

      const run = (async () => {
        setLoading(true)

        let officeId = (lawyer.office_id as string | null) || null
        let office: Record<string, unknown> | null = officeRow

        if (officeId) {
          if (!office || String(office.id) !== officeId) {
            const { data: of } = await supabase
              .from('offices')
              .select(OFFICES_SELECT_SAFE)
              .eq('id', officeId)
              .maybeSingle()
            office = of ? (of as unknown as Record<string, unknown>) : null
            if (!office || (office as { is_active?: boolean }).is_active === false) {
              officeId = null
              office = null
            }
          }
        }

        // Auto-seleção silenciosa — no máx. 1× por sessão de sync (evita loop).
        if (!officeId && !syncingOfficeRef.current) {
          syncingOfficeRef.current = true
          try {
            const { data: mem } = await supabase
              .from('office_members')
              .select('office_id')
              .eq('lawyer_id', lawyer.id)
              .limit(20)

            const memIds = (mem || []).map((m) => m.office_id as string).filter(Boolean)
            if (memIds.length) {
              const { data: offices } = await supabase
                .from('offices')
                .select(OFFICES_SELECT_SAFE)
                .in('id', memIds)
              const ativos = ((offices as unknown as Record<string, unknown>[]) || []).filter(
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
                const { error } = await supabase
                  .from('lawyers')
                  .update(patch)
                  .eq('id', lawyer.id)
                if (!error) {
                  patchLawyer(patch)
                  try {
                    localStorage.setItem(OFFICE_STORAGE_KEY, officeId)
                  } catch {
                    /* ignore */
                  }
                  // refreshOffices 1× — NÃO chama refresh do cadastro de novo.
                  void officeScopeRef.current?.refreshOffices()
                }
              }
            }
          } finally {
            // Mantém true até force explícito para não re-sync em loop.
          }
        }

        setOfficeRow(office)

        const equipe = await avaliarFazParteDeEquipe(supabase, lawyer.id)
        const prog = computeProgresso(
          lawyer as Record<string, unknown>,
          office,
          oabs,
          equipe,
        )
        lawyerIdRef.current = lawyer.id
        fetchedAt.current = Date.now()
        setProgresso(prog)
        setLoading(false)
        return prog
      })()

      inflight.current = run
      try {
        return await run
      } finally {
        inflight.current = null
      }
    },
    [
      profileLoading,
      oabsLoading,
      lawyer,
      oabs,
      officeRow,
      progresso,
      supabase,
      patchLawyer,
      computeProgresso,
    ],
  )

  // 1× quando perfil+oabs prontos; não re-roda por mudança de identity do officeScope.
  const lawyerId = lawyer?.id ?? null
  const officeIdKey = lawyer?.office_id ?? null
  useEffect(() => {
    if (profileLoading || oabsLoading) return
    if (!lawyerId) {
      setLoading(false)
      setProgresso(null)
      return
    }
    void refresh(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só reage a ids estáveis
  }, [profileLoading, oabsLoading, lawyerId, officeIdKey, oabs.length])

  useEffect(() => {
    if (consumirCadastroRecemCompleto()) {
      showToast('Cadastro completo!', 'ok')
      limparSnoozeModalCadastro()
    }
  }, [pathname])

  useEffect(() => {
    if (loading || !progresso || progresso.completo) return
    if (!deveAbrirModalCadastro({ completo: false, pathname })) return
    const naHome = pathname === '/dashboard' || pathname === '/ia'
    if (!naHome) return
    setModalOpen(true)
  }, [loading, progresso, pathname])

  const abrirModal = useCallback(
    (opts?: { forcar?: boolean }) => {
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
    if (!lawyer?.id) return false

    const equipe = await avaliarFazParteDeEquipe(supabase, lawyer.id)
    if (equipe.fazParte) {
      showToast('Você já faz parte de um escritório com equipe.', 'erro')
      setPodeAtuarSemEscritorio(false)
      setOfficeNomeEquipe(equipe.officeNome)
      return false
    }

    const me = lawyer
    const nomeAdv = String(me.name || '').trim() || 'Advogado'
    const { officeId, error } = await criarEscritorioParaDono(
      supabase,
      {
        id: me.id,
        name: me.name,
        email: me.email,
        office_name: nomeAdv,
        logo_url: me.logo_url,
        phone: me.phone,
        whatsapp: me.whatsapp,
        cep: me.cep,
        cidade: me.cidade,
        estado: me.estado,
        endereco: me.endereco,
      },
      {
        tipo_atuacao: 'autonomo',
      },
    )
    if (error || !officeId) {
      showToast(error || 'Não foi possível criar o escritório individual.', 'erro')
      return false
    }

    {
      const upd = await supabase
        .from('lawyers')
        .update({ office_name: nomeAdv, office_id: officeId })
        .eq('id', me.id)
      if (upd.error) {
        console.error('[cadastro] update lawyers:', upd.error.message)
      }
      patchLawyer({
        atuo_sem_sociedade: true,
        office_name: nomeAdv,
        office_id: officeId,
      })
    }

    {
      const { error: officeUpdErr } = await salvarEscritorioRpc(supabase, {
        tipo_atuacao: 'autonomo',
        nome: nomeAdv,
      })
      if (officeUpdErr) {
        showToast(officeUpdErr, 'erro')
        return false
      }
    }

    try {
      localStorage.setItem(OFFICE_STORAGE_KEY, officeId)
    } catch {
      /* ignore */
    }
    syncingOfficeRef.current = false
    fetchedAt.current = 0
    await officeScopeRef.current?.refreshOffices()
    await refreshLawyer(true)
    await refreshOabs()
    await refresh(true)
    showToast('Escritório individual criado.', 'ok')
    return true
  }, [lawyer, supabase, patchLawyer, refreshLawyer, refreshOabs, refresh])

  const refreshForced = useCallback(() => {
    syncingOfficeRef.current = false
    fetchedAt.current = 0
    return refresh(true)
  }, [refresh])

  const value = useMemo<CadastroIncompletoContextValue>(
    () => ({
      loading: loading || profileLoading || oabsLoading,
      progresso,
      completo: Boolean(progresso?.completo),
      modalAberto: modalOpen,
      refresh: refreshForced,
      abrirModal,
      fecharModal,
      atuarSemEscritorio,
      podeAtuarSemEscritorio,
      officeNomeEquipe,
    }),
    [
      loading,
      profileLoading,
      oabsLoading,
      progresso,
      modalOpen,
      refreshForced,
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
