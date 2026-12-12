'use client'

import { useEffect, useState } from 'react'
import { BookOpen, FileStack } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { ScrollPills } from '@/components/layout/ScrollPills'
import { TabTransition } from '@/components/motion/TabTransition'
import { ModelosProntosLista } from './_components/ModelosProntosLista'
import { CursoPainel } from './_components/CursoPainel'

export default function ModelosProntosPage() {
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

  return (
    <PageContainer
      title="Modelos Prontos"
      subtitle="Documentos em branco (.docx) e curso Marple"
      backFallback="/dashboard"
    >
      <ScrollPills
        isLight={isLight}
        aria-label="Seções"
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
    </PageContainer>
  )
}
