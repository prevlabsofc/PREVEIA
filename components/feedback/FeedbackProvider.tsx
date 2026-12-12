'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { ReportarProblemaModal } from '@/components/feedback/ReportarProblemaModal'
import { NpsModal } from '@/components/feedback/NpsModal'
import { instalarCapturaConsoleErros } from '@/components/feedback/console-erros'
import type { NpsGatilho } from '@/components/feedback/tipos'
import { useOfficeScopeOptional } from '@/components/providers/OfficeProvider'

type Ctx = {
  abrirReportarProblema: () => void
}

const FeedbackCtx = createContext<Ctx>({
  abrirReportarProblema: () => {},
})

export function useFeedback() {
  return useContext(FeedbackCtx)
}

type Props = {
  children: React.ReactNode
  isLight?: boolean
}

export function FeedbackProvider({ children, isLight = false }: Props) {
  const officeScope = useOfficeScopeOptional()
  const officeId =
    officeScope?.selectedOfficeId || officeScope?.currentOffice?.id || null

  const [reportOpen, setReportOpen] = useState(false)
  const [npsOpen, setNpsOpen] = useState(false)
  const [npsGatilho, setNpsGatilho] = useState<NpsGatilho>('manual')

  useEffect(() => {
    instalarCapturaConsoleErros()
  }, [])

  useEffect(() => {
    let cancelled = false
    const t = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch('/api/feedback/nps')
          if (!res.ok) return
          const data = (await res.json()) as {
            mostrar?: boolean
            gatilho?: NpsGatilho
          }
          if (cancelled) return
          if (data.mostrar) {
            setNpsGatilho(data.gatilho || '30_dias')
            setNpsOpen(true)
          }
        } catch {
          /* silencioso */
        }
      })()
    }, 2500)
    return () => {
      cancelled = true
      window.clearTimeout(t)
    }
  }, [])

  const abrirReportarProblema = useCallback(() => setReportOpen(true), [])

  const value = useMemo(
    () => ({ abrirReportarProblema }),
    [abrirReportarProblema],
  )

  return (
    <FeedbackCtx.Provider value={value}>
      {children}
      <ReportarProblemaModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        isLight={isLight}
        officeId={officeId}
      />
      <NpsModal
        open={npsOpen}
        gatilho={npsGatilho}
        onClose={() => setNpsOpen(false)}
        onEnviado={() => setNpsOpen(false)}
        isLight={isLight}
      />
    </FeedbackCtx.Provider>
  )
}
