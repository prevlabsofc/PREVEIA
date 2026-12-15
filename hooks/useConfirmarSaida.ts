'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  navegarComGuardFormularioPeca,
  registrarGuardFormularioPeca,
  type AcaoSaidaPendente,
} from '@/lib/navegacao/guard-formulario-peca'

export type ModalSaidaEstado = {
  aberto: boolean
  salvando: boolean
  salvarRascunho: () => Promise<void>
  descartar: () => void
  continuarEditando: () => void
}

type Opcoes = {
  /** Quando true, intercepta saída (modal / beforeunload / links). */
  ativo: boolean
  /** Formulário com alterações não salvas desde o último salvamento. */
  sujo: boolean
  salvarRascunho: () => Promise<boolean>
  descartarAlteracoes: () => void
}

/**
 * Um único hook para pergunta ao sair: modal, beforeunload, links internos e popstate.
 * Registra guard global usado por BackButton e navegação da shell.
 */
export function useConfirmarSaida(opts: Opcoes): {
  modal: ModalSaidaEstado
  executarSaida: (acao: AcaoSaidaPendente) => void
} {
  const router = useRouter()
  const pendingRef = useRef<AcaoSaidaPendente | null>(null)
  const [aberto, setAberto] = useState(false)
  const [salvando, setSalvando] = useState(false)

  const sujo = opts.ativo && opts.sujo

  const fecharModal = useCallback(() => {
    setAberto(false)
    pendingRef.current = null
  }, [])

  const executarSaida = useCallback(
    (acao: AcaoSaidaPendente) => {
      if (!sujo) {
        acao()
        return
      }
      pendingRef.current = acao
      setAberto(true)
    },
    [sujo],
  )

  const continuarEditando = useCallback(() => {
    fecharModal()
  }, [fecharModal])

  const descartar = useCallback(() => {
    opts.descartarAlteracoes()
    const acao = pendingRef.current
    fecharModal()
    if (acao) acao()
  }, [opts, fecharModal])

  const salvarRascunho = useCallback(async () => {
    setSalvando(true)
    try {
      const ok = await opts.salvarRascunho()
      if (!ok) return
      const acao = pendingRef.current
      fecharModal()
      if (acao) acao()
    } finally {
      setSalvando(false)
    }
  }, [opts, fecharModal])

  useEffect(() => {
    if (!opts.ativo) {
      registrarGuardFormularioPeca(null)
      return
    }
    registrarGuardFormularioPeca({
      sujo: () => opts.sujo,
      abrirModal: executarSaida,
      aoDescartarESair: descartar,
      aoSalvarESair: opts.salvarRascunho,
    })
    return () => registrarGuardFormularioPeca(null)
  }, [opts.ativo, opts.sujo, opts.salvarRascunho, executarSaida, descartar])

  useEffect(() => {
    if (!sujo) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [sujo])

  useEffect(() => {
    if (!sujo) return
    const push = () => {
      try {
        window.history.pushState({ marpleGuardPeca: 1 }, '', window.location.href)
      } catch {
        /* ignore */
      }
    }
    push()
    const onPopState = () => {
      push()
      executarSaida(() => router.back())
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [sujo, executarSaida, router])

  useEffect(() => {
    if (!sujo) return
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented) return
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const target = e.target
      if (!(target instanceof Element)) return
      const anchor = target.closest('a[href]')
      if (!(anchor instanceof HTMLAnchorElement)) return
      if (anchor.target === '_blank' || anchor.hasAttribute('download')) return
      const href = anchor.getAttribute('href')
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:'))
        return
      let url: URL
      try {
        url = new URL(href, window.location.href)
      } catch {
        return
      }
      if (url.origin !== window.location.origin) return
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search &&
        !url.hash
      ) {
        return
      }
      e.preventDefault()
      e.stopPropagation()
      const destino = `${url.pathname}${url.search}${url.hash}`
      executarSaida(() => router.push(destino))
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [sujo, executarSaida, router])

  return {
    modal: {
      aberto,
      salvando,
      salvarRascunho,
      descartar,
      continuarEditando,
    },
    executarSaida,
  }
}

export { navegarComGuardFormularioPeca }