'use client'

import { useMemo, useState } from 'react'
import { notFound } from 'next/navigation'
import { GuidedTour } from '@/components/tutorial/GuidedTour'
import { TUTORIAL_STEPS } from '@/lib/tutorial'

/**
 * Preview isolado do tour (somente em development).
 * Acesse /dev/tour-preview
 */
export default function TourPreviewPage() {
  const [open, setOpen] = useState(true)
  const [isLight, setIsLight] = useState(false)
  const [session, setSession] = useState(0)

  const steps = useMemo(() => TUTORIAL_STEPS, [])

  if (process.env.NODE_ENV === 'production') notFound()

  return (
    <div
      className="min-h-screen p-6"
      style={{ background: isLight ? '#F8F8F8' : '#050505', color: isLight ? '#1E1E1E' : '#fff' }}
    >
      <div className="flex flex-wrap gap-3 mb-8">
        <button
          type="button"
          className="btn-gold px-4 py-2 rounded-xl text-sm font-bold"
          onClick={() => {
            setSession((s) => s + 1)
            setOpen(true)
          }}
        >
          Abrir tour
        </button>
        <button
          type="button"
          className="px-4 py-2 rounded-xl text-sm border"
          style={{ borderColor: '#D4AF37' }}
          onClick={() => setIsLight((v) => !v)}
        >
          Tema: {isLight ? 'claro' : 'escuro'}
        </button>
      </div>

      <div className="flex flex-col gap-4 max-w-sm">
        <a data-tour="ia-geral" className="px-4 py-3 rounded-xl border" style={{ borderColor: '#D4AF37' }}>
          IA Geral
        </a>
        <a data-tour="peticao" className="px-4 py-3 rounded-xl border" style={{ borderColor: '#D4AF37' }}>
          Petição
        </a>
        <a data-tour="clientes" className="px-4 py-3 rounded-xl border" style={{ borderColor: '#D4AF37' }}>
          Clientes
        </a>
        <a data-tour="modelos" className="px-4 py-3 rounded-xl border" style={{ borderColor: '#D4AF37' }}>
          Modelos
        </a>
        <a data-tour="tarefas" className="px-4 py-3 rounded-xl border" style={{ borderColor: '#D4AF37' }}>
          Tarefas
        </a>
        <a data-tour="chat" className="px-4 py-3 rounded-xl border" style={{ borderColor: '#D4AF37' }}>
          Chat
        </a>
        <a data-tour="escritorio" className="px-4 py-3 rounded-xl border" style={{ borderColor: '#D4AF37' }}>
          Escritório
        </a>
        <a data-tour="consumo" className="px-4 py-3 rounded-xl border" style={{ borderColor: '#D4AF37' }}>
          Consumo
        </a>
      </div>

      <GuidedTour
        key={session}
        open={open}
        isLight={isLight}
        steps={steps}
        initialIndex={0}
        onFinish={() => setOpen(false)}
      />
    </div>
  )
}
