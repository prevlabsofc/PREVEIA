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
import { createBrowserClient } from '@supabase/ssr'
import { GuidedTour } from '@/components/tutorial/GuidedTour'
import { useCadastroIncompleto } from '@/components/cadastro/CadastroIncompletoProvider'
import { avaliarFazParteDeEquipe } from '@/lib/equipe'
import {
  filtrarPassos,
  MINI_TOURS,
  parseTutorialMinis,
  TUTORIAL_EVENT,
  TUTORIAL_MINI_EVENT,
  TUTORIAL_STEPS,
  type MiniTourId,
  type TourProfile,
  type TutorialMinisMap,
  type TutorialStep,
} from '@/lib/tutorial'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type TourMode = 'main' | MiniTourId

type TourContextValue = {
  startMain: (opts?: { fromStart?: boolean }) => void
  startMini: (id: MiniTourId) => void
  markMiniSeen: (id: MiniTourId) => Promise<void>
  minis: TutorialMinisMap
  mainOpen: boolean
}

const TourContext = createContext<TourContextValue | null>(null)

export function useTour(): TourContextValue {
  const ctx = useContext(TourContext)
  if (!ctx) {
    return {
      startMain: () => {},
      startMini: () => {},
      markMiniSeen: async () => {},
      minis: {},
      mainOpen: false,
    }
  }
  return ctx
}

type LawyerTourFields = {
  id: string
  tutorial_concluido?: boolean | null
  tutorial_passo?: number | null
  tutorial_minis?: unknown
  office_role?: string | null
  atuo_sem_sociedade?: boolean | null
  is_super_admin?: boolean | null
}

type Props = {
  children: ReactNode
  isLight: boolean
  lawyer: LawyerTourFields | null
  loading: boolean
  onLawyerPatch: (patch: Partial<LawyerTourFields>) => void
}

export function TourProvider({
  children,
  isLight,
  lawyer,
  loading,
  onLawyerPatch,
}: Props) {
  const cadastro = useCadastroIncompleto()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<TourMode>('main')
  const [steps, setSteps] = useState<TutorialStep[]>([])
  const [initialIndex, setInitialIndex] = useState(0)
  const [minis, setMinis] = useState<TutorialMinisMap>({})
  const [profile, setProfile] = useState<TourProfile>({
    isOfficeAdmin: false,
    temEquipe: false,
    autonomo: false,
  })
  const autoStarted = useRef(false)
  const sawCadastroModal = useRef(false)
  const saving = useRef(false)

  useEffect(() => {
    if (!lawyer) return
    setMinis(parseTutorialMinis(lawyer.tutorial_minis))
  }, [lawyer?.id, lawyer?.tutorial_minis])

  useEffect(() => {
    if (!lawyer?.id) return
    let cancelled = false
    const autonomo = Boolean(lawyer.atuo_sem_sociedade)
    const role = String(lawyer.office_role || '').toLowerCase()
    const isOfficeAdmin =
      Boolean(lawyer.is_super_admin) ||
      role === 'owner' ||
      role === 'dono' ||
      role === 'admin'

    void (async () => {
      const equipe = await avaliarFazParteDeEquipe(supabase, lawyer.id)
      if (cancelled) return
      setProfile({
        isOfficeAdmin,
        temEquipe: equipe.fazParte && !autonomo,
        autonomo,
      })
    })()

    return () => {
      cancelled = true
    }
  }, [
    lawyer?.id,
    lawyer?.atuo_sem_sociedade,
    lawyer?.office_role,
    lawyer?.is_super_admin,
  ])

  const persist = useCallback(
    async (patch: {
      tutorial_concluido?: boolean
      tutorial_passo?: number | null
      tutorial_minis?: TutorialMinisMap
    }) => {
      if (!lawyer?.id || saving.current) return
      saving.current = true
      try {
        const body: Record<string, unknown> = {}
        if (patch.tutorial_concluido !== undefined) {
          body.tutorial_concluido = patch.tutorial_concluido
        }
        if (patch.tutorial_passo !== undefined) {
          body.tutorial_passo = patch.tutorial_passo
        }
        if (patch.tutorial_minis !== undefined) {
          body.tutorial_minis = patch.tutorial_minis
        }
        // tutorial_passo / tutorial_minis podem não existir até migration.
        let { error } = await supabase.from('lawyers').update(body).eq('id', lawyer.id)
        if (error && (body.tutorial_passo !== undefined || body.tutorial_minis !== undefined)) {
          const soConcluido: Record<string, unknown> = {}
          if (patch.tutorial_concluido !== undefined) {
            soConcluido.tutorial_concluido = patch.tutorial_concluido
          }
          if (Object.keys(soConcluido).length) {
            ;({ error } = await supabase
              .from('lawyers')
              .update(soConcluido)
              .eq('id', lawyer.id))
          } else {
            error = null
          }
        }
        if (error) {
          console.warn('Falha ao salvar progresso do tutorial:', error.message)
        }
        onLawyerPatch(patch)
      } finally {
        saving.current = false
      }
    },
    [lawyer?.id, onLawyerPatch],
  )

  const startMain = useCallback(
    (opts?: { fromStart?: boolean }) => {
      const list = filtrarPassos(TUTORIAL_STEPS, profile)
      if (list.length === 0) return
      let idx = 0
      if (!opts?.fromStart && lawyer?.tutorial_passo != null) {
        idx = Math.min(Math.max(0, lawyer.tutorial_passo), list.length - 1)
      }
      setMode('main')
      setSteps(list)
      setInitialIndex(idx)
      setOpen(true)
    },
    [profile, lawyer?.tutorial_passo],
  )

  const startMini = useCallback(
    (id: MiniTourId) => {
      if (open) return
      const raw = MINI_TOURS[id] || []
      const list = filtrarPassos(raw, profile)
      if (list.length === 0) return
      setMode(id)
      setSteps(list)
      setInitialIndex(0)
      setOpen(true)
    },
    [open, profile],
  )

  const markMiniSeen = useCallback(
    async (id: MiniTourId) => {
      const next = { ...minis, [id]: true }
      setMinis(next)
      await persist({ tutorial_minis: next })
    },
    [minis, persist],
  )

  useEffect(() => {
    if (cadastro.modalAberto) sawCadastroModal.current = true
  }, [cadastro.modalAberto])

  // Auto-start: depois do cadastro mínimo (nunca junto com o modal)
  useEffect(() => {
    if (autoStarted.current) return
    if (!lawyer?.id || loading || cadastro.loading) return
    if (lawyer.tutorial_concluido === true) {
      autoStarted.current = true
      return
    }
    // Espera o pop-up de cadastro fechar (um de cada vez)
    if (cadastro.modalAberto) return

    // Cadastro incompleto: espera o modal aparecer e fechar; se snooze impedir abertura, libera após delay
    if (!cadastro.completo && !sawCadastroModal.current) {
      const t = window.setTimeout(() => {
        if (autoStarted.current || cadastro.modalAberto) return
        autoStarted.current = true
        startMain()
      }, 2800)
      return () => window.clearTimeout(t)
    }

    autoStarted.current = true
    const t = window.setTimeout(() => startMain(), 700)
    return () => window.clearTimeout(t)
  }, [
    lawyer?.id,
    lawyer?.tutorial_concluido,
    loading,
    cadastro.loading,
    cadastro.completo,
    cadastro.modalAberto,
    startMain,
  ])

  useEffect(() => {
    function onReplay() {
      startMain({ fromStart: true })
    }
    function onMini(e: Event) {
      const id = (e as CustomEvent).detail?.id as MiniTourId | undefined
      if (id) startMini(id)
    }
    window.addEventListener(TUTORIAL_EVENT, onReplay)
    window.addEventListener(TUTORIAL_MINI_EVENT, onMini)
    return () => {
      window.removeEventListener(TUTORIAL_EVENT, onReplay)
      window.removeEventListener(TUTORIAL_MINI_EVENT, onMini)
    }
  }, [startMain, startMini])

  const onStepChange = useCallback(
    (index: number) => {
      if (mode !== 'main') return
      void persist({ tutorial_passo: index })
    },
    [mode, persist],
  )

  const onFinish = useCallback(
    async ({ skipped, lastIndex }: { skipped: boolean; lastIndex: number }) => {
      setOpen(false)
      if (mode === 'main') {
        await persist({
          tutorial_concluido: true,
          tutorial_passo: skipped ? lastIndex : null,
        })
        return
      }
      await markMiniSeen(mode)
    },
    [mode, persist, markMiniSeen],
  )

  const value = useMemo<TourContextValue>(
    () => ({
      startMain,
      startMini,
      markMiniSeen,
      minis,
      mainOpen: open && mode === 'main',
    }),
    [startMain, startMini, markMiniSeen, minis, open, mode],
  )

  return (
    <TourContext.Provider value={value}>
      {children}
      <GuidedTour
        open={open}
        isLight={isLight}
        steps={steps}
        initialIndex={initialIndex}
        onFinish={onFinish}
        onStepChange={onStepChange}
      />
    </TourContext.Provider>
  )
}
