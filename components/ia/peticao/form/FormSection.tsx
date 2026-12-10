'use client'

import type { ReactNode } from 'react'

/** Card de seção do formulário de petição — barrinha dourada + título em caixa alta. */
export function FormSection({
  title,
  children,
  className = '',
}: {
  title: string
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`peticao-form-card ${className}`.trim()}>
      <header className="peticao-form-card-header">
        <span className="peticao-form-accent-bar" aria-hidden />
        <h3 className="peticao-form-section-title">{title}</h3>
      </header>
      <div className="peticao-form-card-body">{children}</div>
    </section>
  )
}
