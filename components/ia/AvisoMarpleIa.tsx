'use client'

import Link from 'next/link'

type Props = {
  isLight?: boolean
  className?: string
}

/**
 * Rodapé discreto dos chats com IA (não usar no chat interno entre pessoas).
 */
export function AvisoMarpleIa({ className = '' }: Props) {
  return (
    <p
      data-testid="aviso-marple-ia"
      className={`text-center px-3 mt-1.5 mb-0 select-none ${className}`}
      style={{
        fontSize: 12,
        lineHeight: 1.4,
        color: 'var(--text-muted)',
        background: 'transparent',
        border: 'none',
      }}
    >
      A Marple IA pode cometer erros. Revise as informações importantes.{' '}
      <Link
        href="/termos"
        className="underline-offset-2 hover:underline"
        style={{ color: 'var(--text-muted)', textDecoration: 'none' }}
      >
        Termos
      </Link>
    </p>
  )
}
