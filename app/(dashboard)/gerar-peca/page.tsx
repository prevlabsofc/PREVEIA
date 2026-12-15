'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { BookOpen, BookTemplate, FileText } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageTitle } from '@/components/ui/PageTitle'
import { ScrollPills } from '@/components/layout/ScrollPills'
import { TabTransition } from '@/components/motion/TabTransition'
import { AgentesPageContent } from '../agentes/page'
import { ModelosPageContent } from '../modelos/page'
import { ModelosProntosPageContent } from '../modelos-prontos/page'
import { ContinuarDeRascunhoBloco } from '@/components/rascunhos/ContinuarDeRascunhoBloco'
import { navegarComGuardFormularioPeca } from '@/lib/navegacao/guard-formulario-peca'

const TAB_IDS = ['fluxos', 'meus-modelos', 'modelos-prontos'] as const
type TabId = (typeof TAB_IDS)[number]

function tabValido(raw: string | null): TabId {
  if (raw && TAB_IDS.includes(raw as TabId)) return raw as TabId
  return 'fluxos'
}

function GerarPecaInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const tab = tabValido(searchParams.get('tab'))
  const [isLight, setIsLight] = useState(false)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const obs = new MutationObserver(check)
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])

  const setTab = useCallback(
    (id: string) => {
      const next = tabValido(id)
      if (next === tab) return
      const q = new URLSearchParams(searchParams.toString())
      q.set('tab', next)
      const destino = `/gerar-peca?${q.toString()}`
      navegarComGuardFormularioPeca(() => router.replace(destino))
    },
    [router, searchParams, tab],
  )

  return (
    <PageContainer
      title={<PageTitle icon={FileText} accent="Gerar peça" />}
      subtitle="Fluxos de petição, seus modelos e modelos prontos em um só lugar."
      backFallback="/dashboard"
    >
      <ContinuarDeRascunhoBloco isLight={isLight} />

      <ScrollPills
        isLight={isLight}
        aria-label="Áreas de geração de peças"
        value={tab}
        onChange={setTab}
        className="mb-5"
        items={[
          { id: 'fluxos', label: 'Fluxos', icon: <FileText className="w-3.5 h-3.5" /> },
          {
            id: 'meus-modelos',
            label: 'Meus modelos',
            icon: <BookTemplate className="w-3.5 h-3.5" />,
          },
          {
            id: 'modelos-prontos',
            label: 'Modelos prontos',
            icon: <BookOpen className="w-3.5 h-3.5" />,
          },
        ]}
      />

      <TabTransition tabKey={tab}>
        {tab === 'fluxos' && <AgentesPageContent embedded />}
        {tab === 'meus-modelos' && <ModelosPageContent embedded />}
        {tab === 'modelos-prontos' && <ModelosProntosPageContent embedded />}
      </TabTransition>
    </PageContainer>
  )
}

export default function GerarPecaPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[40vh] flex items-center justify-center">
          <div
            className="w-8 h-8 rounded-full border-2 animate-spin"
            style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
          />
        </div>
      }
    >
      <GerarPecaInner />
    </Suspense>
  )
}