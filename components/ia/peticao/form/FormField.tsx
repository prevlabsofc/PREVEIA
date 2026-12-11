'use client'

import type { ReactNode } from 'react'

/** Rótulo + asterisco dourado + campo + ajuda/erro. */
export function FormField({
  label,
  required,
  help,
  error,
  children,
  className = '',
  htmlFor,
  fieldKey,
}: {
  label?: string
  required?: boolean
  help?: ReactNode
  error?: string
  children: ReactNode
  className?: string
  htmlFor?: string
  /** Chave do campo para scroll/destaque na validação (ex.: periodo_segurado). */
  fieldKey?: string
}) {
  return (
    <div
      className={`peticao-form-field ${className}`.trim()}
      data-field={fieldKey || undefined}
      style={error ? { outline: '1px solid rgba(239,68,68,0.45)', borderRadius: 10, padding: 4 } : undefined}
    >
      {label ? (
        <label className="peticao-form-label" htmlFor={htmlFor}>
          {label}
          {required ? <span className="peticao-form-req">*</span> : null}
        </label>
      ) : null}
      {children}
      {error ? <p className="peticao-form-error" style={{ color: '#ef4444' }}>{error}</p> : null}
      {!error && help ? <p className="peticao-form-help">{help}</p> : null}
    </div>
  )
}
