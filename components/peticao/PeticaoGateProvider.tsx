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
import { ModalAntesPrimeiraPeticao } from '@/components/peticao/ModalAntesPrimeiraPeticao'
import {
  carregarPeticaoPrerequisitos,
  salvarPeticaoPrerequisitos,
  type PeticaoPrerequisitosEstado,
  type PeticaoPrerequisitosForm,
} from '@/lib/peticao-prerequisitos'
import type { Database } from '@/lib/supabase/database.types'

type PendingAction = () => void | Promise<void>

type PeticaoGateContextValue = {
  /** Executa a ação se pré-requisitos ok; senão abre o modal e retoma após salvar. */
  runWithPeticaoGate: (action: PendingAction) => Promise<boolean>
  /** Força recarregar o estado (ex.: após editar em Institucional). */
  invalidatePeticaoGate: () => void
}

const PeticaoGateContext = createContext<PeticaoGateContextValue | null>(null)

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

export function PeticaoGateProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [estado, setEstado] = useState<PeticaoPrerequisitosEstado | null>(null)
  const [isLight, setIsLight] = useState(false)
  const pendingRef = useRef<PendingAction | null>(null)
  const cacheRef = useRef<PeticaoPrerequisitosEstado | null>(null)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const invalidatePeticaoGate = useCallback(() => {
    cacheRef.current = null
  }, [])

  const loadEstado = useCallback(async (): Promise<PeticaoPrerequisitosEstado | null> => {
    if (cacheRef.current?.completo) return cacheRef.current
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return null
    const next = await carregarPeticaoPrerequisitos(supabase, user.id)
    cacheRef.current = next
    return next
  }, [])

  const runWithPeticaoGate = useCallback(
    async (action: PendingAction): Promise<boolean> => {
      const atual = await loadEstado()
      if (atual?.completo) {
        await action()
        return true
      }
      if (!atual) {
        // Sem perfil: tenta seguir (evita deadlock); API autenticará.
        await action()
        return true
      }
      // Regra 3: se não há obrigatórios faltando, não abre o modal
      const faltando = atual.campos.filter(
        (c) => c.obrigatorio && !c.dispensado && !c.preenchido,
      )
      if (faltando.length === 0) {
        await action()
        return true
      }
      pendingRef.current = action
      setEstado(atual)
      setError(null)
      setOpen(true)
      return false
    },
    [loadEstado],
  )

  const onClose = useCallback(() => {
    setOpen(false)
    setError(null)
    pendingRef.current = null
  }, [])

  const onSalvar = useCallback(
    async (form: PeticaoPrerequisitosForm) => {
      if (!estado) return
      setSaving(true)
      setError(null)
      const result = await salvarPeticaoPrerequisitos(supabase, estado, form)
      if (!result.ok) {
        setError(result.error)
        setSaving(false)
        return
      }
      cacheRef.current = null
      setOpen(false)
      setSaving(false)
      const action = pendingRef.current
      pendingRef.current = null
      if (action) await action()
    },
    [estado],
  )

  const value = useMemo(
    () => ({ runWithPeticaoGate, invalidatePeticaoGate }),
    [runWithPeticaoGate, invalidatePeticaoGate],
  )

  return (
    <PeticaoGateContext.Provider value={value}>
      {children}
      <ModalAntesPrimeiraPeticao
        open={open}
        lawyerId={estado?.lawyerId}
        fazParteDeEquipe={estado?.fazParteDeEquipe === true}
        officeNomeEquipe={estado?.officeNomeEquipe || null}
        initial={
          estado?.form || {
            nome_advogado: '',
            cpf: '',
            oab_numero: '',
            oab_uf: 'SP',
            endereco_diferente: false,
            endereco: {
              cep: '',
              logradouro: '',
              numero: '',
              complemento: '',
              bairro: '',
              cidade: '',
              uf: '',
            },
            email_intimacao: '',
            nome_escritorio: '',
            atuo_sem_sociedade: false,
            selfie_url: '',
            logo_url: '',
            telefone: '',
            cnpj: '',
            oab_sociedade: '',
          }
        }
        isLight={isLight}
        saving={saving}
        error={error}
        onClose={onClose}
        onSalvar={onSalvar}
      />
    </PeticaoGateContext.Provider>
  )
}

export function usePeticaoGate(): PeticaoGateContextValue {
  const ctx = useContext(PeticaoGateContext)
  if (!ctx) {
    return {
      runWithPeticaoGate: async (action) => {
        await action()
        return true
      },
      invalidatePeticaoGate: () => {},
    }
  }
  return ctx
}
