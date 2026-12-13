'use client'

import { useEffect, useRef } from 'react'
import { useTour } from '@/components/tutorial/TourProvider'
import { useProfile } from '@/components/providers/ProfileProvider'
import { readTutorialChatLocal } from '@/lib/perfil/fetch-tutorial-chat'

const SESSION_PREFIX = 'marple:tutorial_chat_shown:'

function sessionKey(lawyerId: string) {
  return `${SESSION_PREFIX}${lawyerId}`
}

function readSession(lawyerId: string): boolean {
  try {
    return sessionStorage.getItem(sessionKey(lawyerId)) === '1'
  } catch {
    return false
  }
}

export function markChatTutorialSession(lawyerId: string) {
  try {
    sessionStorage.setItem(sessionKey(lawyerId), '1')
  } catch {
    /* sessionStorage indisponível */
  }
}

type Props = {
  /** Página pronta (ex.: conversas carregadas). */
  enabled?: boolean
  delayMs?: number
}

/**
 * Tutorial do chat IA: só na 1ª entrada na conta (tutorial_chat_concluido).
 * Fallback localStorage se o save no banco falhou — não reaparece.
 * Não abre junto com o tutorial geral do dashboard.
 */
export function ChatTutorialOnMount({ enabled = true, delayMs = 900 }: Props) {
  const { startMini, mainOpen } = useTour()
  const { lawyer, loading, ready } = useProfile()
  const tried = useRef(false)

  useEffect(() => {
    if (!enabled || tried.current) return
    if (!ready || loading || !lawyer?.id) return
    if (mainOpen) return
    if (lawyer.onboarding_done === false) return
    if (lawyer.tutorial_chat_concluido === true || readTutorialChatLocal(lawyer.id)) {
      tried.current = true
      return
    }
    if (readSession(lawyer.id)) {
      tried.current = true
      return
    }
    // Ainda no tutorial geral — esperar (não aparecer junto).
    if (lawyer.tutorial_concluido === false) return

    tried.current = true
    markChatTutorialSession(lawyer.id)
    const t = window.setTimeout(() => startMini('ia'), delayMs)
    return () => window.clearTimeout(t)
  }, [
    enabled,
    delayMs,
    ready,
    loading,
    lawyer?.id,
    lawyer?.tutorial_chat_concluido,
    lawyer?.tutorial_concluido,
    lawyer?.onboarding_done,
    mainOpen,
    startMini,
  ])

  return null
}
