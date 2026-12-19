'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { ErroAvisoCard } from '@/components/erros/ErroAvisoCard'
import { ErroBoundary } from '@/components/erros/ErroBoundary'
import {
  definirIdentidadeErro,
  instalarListenersErroGlobais,
  obterVersaoApp,
  ouvirAvisosErro,
  type RelatorioErro,
} from '@/lib/erros'
import { useOfficeScopeOptional } from '@/components/providers/OfficeProvider'
import { useProfile } from '@/components/providers/profile-hooks'

type ToastItem = {
  id: string
  relatorio: RelatorioErro
  onRetry?: () => void
}

type ErroCtx = {
  isLight: boolean
  mostrarErro: (relatorio: RelatorioErro, onRetry?: () => void) => void
  fecharToast: (id: string) => void
}

const Ctx = createContext<ErroCtx>({
  isLight: false,
  mostrarErro: () => {},
  fecharToast: () => {},
})

export function useErroMarple() {
  return useContext(Ctx)
}

type Props = {
  children: React.ReactNode
  isLight?: boolean
}

export function ErroProvider({ children, isLight = false }: Props) {
  const { lawyer } = useProfile()
  const officeScope = useOfficeScopeOptional()
  const officeId =
    officeScope?.selectedOfficeId || officeScope?.currentOffice?.id || null

  const [toasts, setToasts] = useState<ToastItem[]>([])

  useEffect(() => {
    definirIdentidadeErro({
      userId: lawyer?.id || null,
      officeId,
    })
  }, [lawyer?.id, officeId])

  useEffect(() => {
    void obterVersaoApp()
    instalarListenersErroGlobais()
  }, [])

  const fecharToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const mostrarErro = useCallback((relatorio: RelatorioErro, onRetry?: () => void) => {
    const id = `${relatorio.codigo}-${Date.now()}`
    setToasts((prev) => {
      // Evita empilhar o mesmo código
      const semDup = prev.filter((t) => t.relatorio.codigo !== relatorio.codigo)
      return [...semDup, { id, relatorio, onRetry }].slice(-3)
    })
  }, [])

  useEffect(() => {
    return ouvirAvisosErro((evento) => {
      if (evento.tipo === 'online') {
        setToasts((prev) => prev.filter((t) => !t.relatorio.someQuandoOnline))
        return
      }
      if (evento.modo === 'tela') {
        // Boundary trata tela; ainda assim mostra toast se não houver boundary ativo
        mostrarErro(evento.relatorio, evento.onRetry)
        return
      }
      mostrarErro(evento.relatorio, evento.onRetry)
    })
  }, [mostrarErro])

  const value = useMemo(
    () => ({ isLight, mostrarErro, fecharToast }),
    [isLight, mostrarErro, fecharToast],
  )

  const bottom = 'calc(var(--marple-bottom-nav-space, 0px) + env(safe-area-inset-bottom, 0px) + 1rem)'

  return (
    <Ctx.Provider value={value}>
      <ErroBoundary isLight={isLight}>{children}</ErroBoundary>

      <div
        className="pointer-events-none fixed right-4 z-[99990] flex flex-col gap-3 items-end"
        style={{ bottom }}
        aria-live="assertive"
      >
        {toasts.map((t) => (
          <div key={t.id} className="pointer-events-auto">
            <ErroAvisoCard
              relatorio={t.relatorio}
              isLight={isLight}
              variante="toast"
              onRetry={t.onRetry}
              onClose={() => fecharToast(t.id)}
            />
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}
