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
}: {
  label?: string
  required?: boolean
  help?: ReactNode
  error?: string
  children: ReactNode
  className?: string
  htmlFor?: string
}) {
  return (
    <div className={`peticao-form-field ${className}`.trim()}>
      {label ? (
        <label className="peticao-form-label" htmlFor={htmlFor}>
          {label}
          {required ? <span className="peticao-form-req">*</span> : null}
        </label>
      ) : null}
      {children}
      {error ? <p className="peticao-form-error">{error}</p> : null}
      {!error && help ? <p className="peticao-form-help">{help}</p> : null}
    </div>
  )
}
