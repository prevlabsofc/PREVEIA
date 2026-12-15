'use client'

import type { InputHTMLAttributes } from 'react'

/** Campo curto: CPF, data, CEP, NB — altura 48px, fonte 16px. */
export function CampoTexto({
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`input-glass campo-texto-curto ${className}`.trim()}
    />
  )
}
