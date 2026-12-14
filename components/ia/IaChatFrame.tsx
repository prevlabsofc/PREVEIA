'use client'

import { usePathname } from 'next/navigation'
import { useMemo } from 'react'
import IaChatApp from '@/components/ia/IaChatApp'

/**
 * Layout único de /ia e /ia/c/[id]: mesmo IaChatApp (composer + lista rolável).
 * Mantém o chat montado ao navegar entre as rotas (layout não remonta),
 * para não perder a 1ª mensagem / stream após router.replace.
 */
export function IaChatFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/ia'
  const conversationId = useMemo(() => {
    const m = pathname.match(/^\/ia\/c\/([^/?#]+)/)
    return m?.[1] || null
  }, [pathname])

  return (
    <div className="flex flex-1 flex-col min-h-0 overflow-hidden w-full">
      <IaChatApp initialConversationId={conversationId} />
      {/* Páginas filhas existem só para a URL / metadata de rota */}
      <div className="hidden" aria-hidden>
        {children}
      </div>
    </div>
  )
}
