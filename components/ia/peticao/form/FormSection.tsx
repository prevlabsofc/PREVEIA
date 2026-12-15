'use client'

import type { ReactNode } from 'react'
import { Paperclip } from 'lucide-react'

/** Card de seção do formulário de petição — barrinha dourada + título em caixa alta. */
export function FormSection({
  title,
  children,
  className = '',
  onAnexar,
  anexarLabel = 'Anexar documentos desta seção',
  anexarDisabled = false,
}: {
  title: string
  children: ReactNode
  className?: string
  /** Clique no clipe do título — anexar docs da seção. */
  onAnexar?: () => void
  anexarLabel?: string
  anexarDisabled?: boolean
}) {
  return (
    <section className={`peticao-form-card ${className}`.trim()}>
      <header className="peticao-form-card-header">
        <span className="peticao-form-accent-bar" aria-hidden />
        <h3 className="peticao-form-section-title">{title}</h3>
        {onAnexar ? (
          <button
            type="button"
            className="peticao-form-section-anexar"
            onClick={onAnexar}
            disabled={anexarDisabled}
            title={anexarLabel}
            aria-label={anexarLabel}
          >
            <Paperclip size={14} strokeWidth={2} />
          </button>
        ) : null}
      </header>
      <div className="peticao-form-card-body">{children}</div>
    </section>
  )
}
