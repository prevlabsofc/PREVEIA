'use client'

import { Suspense, useEffect, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { BookOpen, FileStack } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageTitle } from '@/components/ui/PageTitle'
import { ScrollPills } from '@/components/layout/ScrollPills'
import { TabTransition } from '@/components/motion/TabTransition'
import { ModelosProntosLista } from './_components/ModelosProntosLista'
import { CursoPainel } from './_components/CursoPainel'

function ModelosProntosRouteRedirect() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  useEffect(() => {
    if (pathname !== '/modelos-prontos') return
    const q = new URLSearchParams(searchParams.toString())
    q.set('tab', 'modelos-prontos')
    router.replace(`/gerar-peca?${q.toString()}`)
  }, [pathname, router, searchParams])
  return (
    <div className="min-h-[40vh] flex items-center justify-center">
      <div
        className="w-8 h-8 rounded-full border-2 animate-spin"
        style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
      />
    </div>
  )
}

export default function ModelosProntosPage() {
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
      <ModelosProntosRouteRedirect />
    </Suspense>
  )
}

export function ModelosProntosPageContent({ embedded = false }: { embedded?: boolean }) {
  const [tab, setTab] = useState<'modelos' | 'curso'>('modelos')
  const [isLight, setIsLight] = useState(false)

  useEffect(() => {
    const check = () =>
      setIsLight(document.documentElement.classList.contains('light'))
    check()
    const obs = new MutationObserver(check)
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
    return () => obs.disconnect()
  }, [])

  const inner = (
    <>
      <ScrollPills
        isLight={isLight}
        aria-label="Seções de modelos prontos"
        value={tab}
        onChange={(id) => setTab(id as 'modelos' | 'curso')}
        items={[
          {
            id: 'modelos',
            label: 'Modelos prontos',
            icon: <FileStack className="w-3.5 h-3.5" />,
          },
          {
            id: 'curso',
            label: 'Curso',
            icon: <BookOpen className="w-3.5 h-3.5" />,
          },
        ]}
        className="mb-5"
      />

      <TabTransition tabKey={tab}>
        {tab === 'modelos' ? (
          <ModelosProntosLista isLight={isLight} />
        ) : (
          <CursoPainel isLight={isLight} />
        )}
      </TabTransition>
    </>
  )

  if (embedded) return inner

  return (
    <PageContainer
      title={<PageTitle icon={FileStack} lead="Modelos" accent="Prontos" />}
      subtitle="Documentos prontos para baixar e curso Marple"
      backFallback="/dashboard"
    >
      {inner}
    </PageContainer>
  )
}