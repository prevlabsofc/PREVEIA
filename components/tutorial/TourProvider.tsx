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
import { createClientComponentClient } from '@/lib/supabase/client'
import { GuidedTour } from '@/components/tutorial/GuidedTour'
import { useCadastroIncompleto } from '@/components/cadastro/CadastroIncompletoProvider'
import { useProfile } from '@/components/providers/ProfileProvider'
import { useOfficeScopeOptional } from '@/components/providers/OfficeProvider'
import { avaliarFazParteDeEquipe } from '@/lib/equipe'
import { emitProfileUpdated } from '@/lib/perfil/profile-events'
import { writeTutorialChatLocal } from '@/lib/perfil/fetch-tutorial-chat'
import {
  filtrarPassos,
  mergeMinisWithLocal,
  MINI_TOURS,
  parseTutorialMinis,
  readMainTutorialDoneLocal,
  TUTORIAL_EVENT,
  TUTORIAL_GUIA_EVENT,
  TUTORIAL_MINI_EVENT,
  TUTORIAL_STEPS,
  writeMainTutorialDoneLocal,
  writeMiniLocal,
  type MiniTourId,
  type TourProfile,
  type TutorialMinisMap,
  type TutorialStep,
} from '@/lib/tutorial'

const PASSO_LS_PREFIX = 'marple:tutorial_passo:'
const SHOWN_SESSION_PREFIX = 'marple:tutorial_shown_session:'
const RETRY_CHAT_KEY = 'marple:tutorial_chat_retry:'

function passoStorageKey(lawyerId: string) {
  return `${PASSO_LS_PREFIX}${lawyerId}`
}

/** Agenda retry de persistência do tutorial do chat (rede / coluna ausente). */
function scheduleTutorialChatRetry(lawyerId: string) {
  try {
    localStorage.setItem(`${RETRY_CHAT_KEY}${lawyerId}`, '1')
  } catch {
    /* ignora */
  }
}

function consumeTutorialChatRetry(lawyerId: string): boolean {
  try {
    const k = `${RETRY_CHAT_KEY}${lawyerId}`
    if (localStorage.getItem(k) !== '1') return false
    localStorage.removeItem(k)
    return true
  } catch {
    return false
  }
}

function shownSessionKey(lawyerId: string) {
  return `${SHOWN_SESSION_PREFIX}${lawyerId}`
}

function readPassoLocal(lawyerId: string): number | null {
  try {
    const raw = localStorage.getItem(passoStorageKey(lawyerId))
    if (raw == null || raw === '') return null
    const n = Number(raw)
    return Number.isFinite(n) ? n : null
  } catch {
    return null
  }
}

function writePassoLocal(lawyerId: string, index: number) {
  try {
    localStorage.setItem(passoStorageKey(lawyerId), String(index))
  } catch {
    /* localStorage indisponível */
  }
}

function readShownThisSession(lawyerId: string): boolean {
  try {
    return sessionStorage.getItem(shownSessionKey(lawyerId)) === '1'
  } catch {
    return false
  }
}

function markShownThisSession(lawyerId: string) {
  try {
    sessionStorage.setItem(shownSessionKey(lawyerId), '1')
  } catch {
    /* sessionStorage indisponível */
  }
}

type TourMode = 'main' | MiniTourId | 'chat-guia'

type TourContextValue = {
  startMain: (opts?: { fromStart?: boolean }) => void
  startMini: (id: MiniTourId) => void
  markMiniSeen: (id: MiniTourId) => Promise<void>
  markChatTutorialDone: () => Promise<void>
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
      markChatTutorialDone: async () => {},
      minis: {},
      mainOpen: false,
    }
  }
  return ctx
}

type LawyerTourFields = {
  id: string
  tutorial_concluido?: boolean | null
  tutorial_chat_concluido?: boolean | null
  tutorial_passo?: number | null
  tutorial_minis?: unknown
  onboarding_done?: boolean | null
  office_role?: string | null
  atuo_sem_sociedade?: boolean | null
  is_super_admin?: boolean | null
  docs_used_total?: number | null
  docs_count?: number | null
}

type Props = {
  children: ReactNode
  isLight: boolean
  /** @deprecated Preferir useProfile(); mantido por compat com layout. */
  lawyer?: LawyerTourFields | null
  loading?: boolean
  onLawyerPatch?: (patch: Partial<LawyerTourFields>) => void
}

export function TourProvider({
  children,
  isLight,
  lawyer: lawyerProp,
  loading: loadingProp,
  onLawyerPatch: onLawyerPatchProp,
}: Props) {
  const cadastro = useCadastroIncompleto()
  const { lawyer: profileLawyer, loading: profileLoading, patchLawyer } = useProfile()
  const officeScope = useOfficeScopeOptional()
  const supabase = createClientComponentClient()

  const lawyer = (profileLawyer as LawyerTourFields | null) ?? lawyerProp ?? null
  const loading = Boolean(profileLoading || loadingProp)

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
  const [peticoesUsadas, setPeticoesUsadas] = useState<number | null>(null)
  /** Passo só em estado local (+ localStorage). Nunca grava no banco a cada passo. */
  const [localPasso, setLocalPasso] = useState<number | null>(null)
  const autoStarted = useRef(false)
  const sawCadastroModal = useRef(false)
  const saving = useRef(false)
  const shownSessionRef = useRef(false)
  const patchLawyerRef = useRef(patchLawyer)
  const onLawyerPatchRef = useRef(onLawyerPatchProp)
  patchLawyerRef.current = patchLawyer
  onLawyerPatchRef.current = onLawyerPatchProp

  const patchProfile = useCallback((patch: Partial<LawyerTourFields>) => {
    patchLawyerRef.current(patch)
    onLawyerPatchRef.current?.(patch)
  }, [])

  useEffect(() => {
    if (!lawyer?.id) return
    const fromLs = readPassoLocal(lawyer.id)
    setLocalPasso(fromLs)
    shownSessionRef.current = readShownThisSession(lawyer.id)
  }, [lawyer?.id])

  useEffect(() => {
    if (!lawyer?.id) return
    const fromProfile = parseTutorialMinis(lawyer.tutorial_minis)
    setMinis(mergeMinisWithLocal(lawyer.id, fromProfile))
  }, [lawyer?.id, lawyer?.tutorial_minis])

  const membersReady = Boolean(officeScope && !officeScope.membersLoading)
  const membersCount = officeScope?.members?.length ?? 0
  const hasOtherMember = Boolean(
    lawyer?.id &&
      officeScope?.members?.some((m) => m.id && m.id !== lawyer.id),
  )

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

    // Preferir membros já no OfficeProvider (evita 2ª leitura de office_members).
    if (membersReady) {
      setProfile({
        isOfficeAdmin,
        temEquipe: !autonomo && hasOtherMember,
        autonomo,
      })
      return
    }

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
    membersReady,
    membersCount,
    hasOtherMember,
    supabase,
  ])

  // Consumo real (petições) para o card do passo — best-effort, sem loop.
  useEffect(() => {
    if (!lawyer?.id) return
    let cancelled = false
    const fromDocs =
      typeof lawyer.docs_used_total === 'number'
        ? lawyer.docs_used_total
        : typeof lawyer.docs_count === 'number'
          ? lawyer.docs_count
          : null
    if (fromDocs != null) {
      setPeticoesUsadas(fromDocs)
      return
    }
    void (async () => {
      try {
        const res = await fetch('/api/consumo', { credentials: 'same-origin' })
        if (!res.ok || cancelled) return
        const data = (await res.json()) as {
          peticoes?: { usado?: number }
          indisponivel?: boolean
        }
        if (cancelled || data.indisponivel) return
        if (typeof data.peticoes?.usado === 'number') {
          setPeticoesUsadas(data.peticoes.usado)
        }
      } catch {
        /* best-effort */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [lawyer?.id, lawyer?.docs_used_total, lawyer?.docs_count])

  /** Só flags de conclusão / minis — NUNCA tutorial_passo. */
  const persist = useCallback(
    async (patch: {
      tutorial_concluido?: boolean
      tutorial_chat_concluido?: boolean
      tutorial_minis?: TutorialMinisMap
    }) => {
      if (!lawyer?.id || saving.current) return

      if (
        patch.tutorial_concluido === true &&
        lawyer.tutorial_concluido === true &&
        patch.tutorial_minis === undefined &&
        patch.tutorial_chat_concluido === undefined
      ) {
        return
      }
      if (
        patch.tutorial_chat_concluido === true &&
        lawyer.tutorial_chat_concluido === true &&
        patch.tutorial_concluido === undefined &&
        patch.tutorial_minis === undefined
      ) {
        return
      }

      saving.current = true
      try {
        const body: {
          tutorial_concluido?: boolean
          tutorial_chat_concluido?: boolean
          tutorial_minis?: TutorialMinisMap
        } = {}
        if (patch.tutorial_concluido !== undefined) {
          body.tutorial_concluido = patch.tutorial_concluido
        }
        if (patch.tutorial_chat_concluido !== undefined) {
          body.tutorial_chat_concluido = patch.tutorial_chat_concluido
        }
        if (patch.tutorial_minis !== undefined) {
          body.tutorial_minis = patch.tutorial_minis
        }
        if (Object.keys(body).length === 0) return

        // Cast: colunas novas podem falhar até a migration no Dashboard.
        let { error } = await supabase
          .from('lawyers')
          .update(body as never)
          .eq('id', lawyer.id)
        if (error && body.tutorial_minis !== undefined) {
          const fallback: {
            tutorial_concluido?: boolean
            tutorial_chat_concluido?: boolean
          } = {}
          if (patch.tutorial_concluido !== undefined) {
            fallback.tutorial_concluido = patch.tutorial_concluido
          }
          if (patch.tutorial_chat_concluido !== undefined) {
            fallback.tutorial_chat_concluido = patch.tutorial_chat_concluido
          }
          if (Object.keys(fallback).length > 0) {
            ;({ error } = await supabase
              .from('lawyers')
              .update(fallback as never)
              .eq('id', lawyer.id))
          } else {
            error = null
          }
        }
        if (error && body.tutorial_chat_concluido !== undefined) {
          // Coluna ausente / rede: não reabrir tutorial — fallback local + retry depois.
          console.warn('Falha ao salvar tutorial do chat:', error.message)
          if (lawyer.id && body.tutorial_chat_concluido === true) {
            writeTutorialChatLocal(lawyer.id, true)
            scheduleTutorialChatRetry(lawyer.id)
          }
          patchProfile(patch)
          error = null
        } else if (error) {
          console.warn('Falha ao salvar progresso do tutorial:', error.message)
        } else {
          if (lawyer.id && body.tutorial_chat_concluido === true) {
            writeTutorialChatLocal(lawyer.id, true)
          }
          patchProfile(patch)
          emitProfileUpdated()
        }
      } finally {
        saving.current = false
      }
    },
    [
      lawyer?.id,
      lawyer?.tutorial_concluido,
      lawyer?.tutorial_chat_concluido,
      supabase,
      patchProfile,
    ],
  )

  const enrichSteps = useCallback(
    (list: TutorialStep[]): TutorialStep[] => {
      return list.map((s) => {
        if (s.id !== 'consumo') return s
        const zeroPet =
          peticoesUsadas == null ? true : peticoesUsadas <= 0
        const base =
          peticoesUsadas == null
            ? 'Aqui você acompanha o uso do plano (ilustração se a cota ainda não carregou).'
            : `Uso atual: ${peticoesUsadas} ${peticoesUsadas === 1 ? 'petição' : 'petições'} neste ciclo.`
        return {
          ...s,
          description: zeroPet
            ? `${base} Pronto! Gere sua primeira petição.`
            : `${base} Acompanhe limites e upgrade quando precisar.`,
          ctaPrimary: zeroPet
            ? s.ctaPrimary
            : { label: 'Ver planos', href: '/assinatura' },
          ctaSecondary: zeroPet
            ? s.ctaSecondary
            : { label: 'Fechar' },
        }
      })
    },
    [peticoesUsadas],
  )

  const startMain = useCallback(
    (opts?: { fromStart?: boolean }) => {
      const list = enrichSteps(filtrarPassos(TUTORIAL_STEPS, profile))
      if (list.length === 0) return
      let idx = 0
      if (!opts?.fromStart && localPasso != null) {
        idx = Math.min(Math.max(0, localPasso), list.length - 1)
      }
      setMode('main')
      setSteps(list)
      setInitialIndex(idx)
      setOpen(true)
      if (lawyer?.id) {
        markShownThisSession(lawyer.id)
        shownSessionRef.current = true
      }
    },
    [profile, localPasso, enrichSteps, lawyer?.id],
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

  /** Guia pontual do chat — mesma seta; não grava progresso do tutorial principal. */
  const startGuia = useCallback(
    (raw: TutorialStep[]) => {
      const list = filtrarPassos(raw, profile)
      if (list.length === 0) return
      setMode('chat-guia')
      setSteps(list)
      setInitialIndex(0)
      setOpen(true)
    },
    [profile],
  )

  const markMiniSeen = useCallback(
    async (id: MiniTourId) => {
      if (lawyer?.id) writeMiniLocal(lawyer.id, id, true)
      const next = { ...minis, [id]: true }
      setMinis(next)
      await persist({ tutorial_minis: next })
    },
    [minis, persist, lawyer?.id],
  )

  const markChatTutorialDone = useCallback(async () => {
    if (lawyer?.id) {
      try {
        sessionStorage.setItem(`marple:tutorial_chat_shown:${lawyer.id}`, '1')
      } catch {
        /* ignora */
      }
      // Fallback imediato: erro de save não faz o tutorial reaparecer.
      writeTutorialChatLocal(lawyer.id, true)
      patchProfile({ tutorial_chat_concluido: true })
    }
    await persist({ tutorial_chat_concluido: true })
  }, [lawyer?.id, persist, patchProfile])

  useEffect(() => {
    if (cadastro.modalAberto) sawCadastroModal.current = true
  }, [cadastro.modalAberto])

  // Retry de tutorial_chat_concluido se o save anterior falhou (localStorage marcado).
  useEffect(() => {
    if (!lawyer?.id || loading) return
    if (!consumeTutorialChatRetry(lawyer.id)) return
    void persist({ tutorial_chat_concluido: true })
  }, [lawyer?.id, loading, persist])

  // Auto-start: só se tutorial_concluido=false E onboarding_done=true.
  // Nunca junto com o chat de primeiro uso (onboarding_done=false) nem com cadastro modal.
  useEffect(() => {
    if (autoStarted.current) return
    if (!lawyer?.id || loading || cadastro.loading) return

    if (lawyer.tutorial_concluido === true || readMainTutorialDoneLocal(lawyer.id)) {
      autoStarted.current = true
      return
    }

    // Ainda no onboarding/chat de 1º uso — não abrir tutorial.
    if (lawyer.onboarding_done === false) return

    // Já mostrado nesta sessão (ex.: navegou antes do update terminar).
    if (shownSessionRef.current || readShownThisSession(lawyer.id)) {
      autoStarted.current = true
      return
    }

    if (cadastro.modalAberto) return

    if (!cadastro.completo && !sawCadastroModal.current) {
      const t = window.setTimeout(() => {
        if (autoStarted.current || cadastro.modalAberto) return
        if (lawyer.onboarding_done === false) return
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
    lawyer?.onboarding_done,
    loading,
    cadastro.loading,
    cadastro.completo,
    cadastro.modalAberto,
    startMain,
  ])

  useEffect(() => {
    function onReplay() {
      // Manual: abre sem mexer no flag tutorial_concluido.
      startMain({ fromStart: true })
    }
    function onMini(e: Event) {
      const id = (e as CustomEvent).detail?.id as MiniTourId | undefined
      if (id) startMini(id)
    }
    function onGuia(e: Event) {
      const steps = (e as CustomEvent).detail?.steps as TutorialStep[] | undefined
      if (Array.isArray(steps) && steps.length) startGuia(steps)
    }
    window.addEventListener(TUTORIAL_EVENT, onReplay)
    window.addEventListener(TUTORIAL_MINI_EVENT, onMini)
    window.addEventListener(TUTORIAL_GUIA_EVENT, onGuia)
    return () => {
      window.removeEventListener(TUTORIAL_EVENT, onReplay)
      window.removeEventListener(TUTORIAL_MINI_EVENT, onMini)
      window.removeEventListener(TUTORIAL_GUIA_EVENT, onGuia)
    }
  }, [startMain, startMini, startGuia])

  // Só estado local + localStorage — NUNCA UPDATE no banco a cada passo/render.
  const onStepChange = useCallback(
    (index: number) => {
      if (mode !== 'main' || !lawyer?.id) return
      setLocalPasso(index)
      writePassoLocal(lawyer.id, index)
    },
    [mode, lawyer?.id],
  )

  const onFinish = useCallback(
    async ({ skipped, lastIndex }: { skipped: boolean; lastIndex: number }) => {
      setOpen(false)
      if (mode === 'main') {
        if (lawyer?.id) {
          writePassoLocal(lawyer.id, skipped ? lastIndex : lastIndex)
          markShownThisSession(lawyer.id)
          shownSessionRef.current = true
          writeMainTutorialDoneLocal(lawyer.id, true)
        }
        setLocalPasso(skipped ? lastIndex : lastIndex)
        // 1 gravação: só tutorial_concluido (nunca tutorial_passo).
        await persist({ tutorial_concluido: true })
        return
      }
      // Guia pontual do chat: só fecha — não marca progresso.
      if (mode === 'chat-guia') return
      // Tutorial do chat IA: flag próprio (não tutorial_minis).
      if (mode === 'ia') {
        await markChatTutorialDone()
        return
      }
      await markMiniSeen(mode)
    },
    [mode, persist, markMiniSeen, markChatTutorialDone, lawyer?.id],
  )

  const value = useMemo<TourContextValue>(
    () => ({
      startMain,
      startMini,
      markMiniSeen,
      markChatTutorialDone,
      minis,
      mainOpen: open && mode === 'main',
    }),
    [startMain, startMini, markMiniSeen, markChatTutorialDone, minis, open, mode],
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
        peticoesUsadas={peticoesUsadas}
      />
    </TourContext.Provider>
  )
}
