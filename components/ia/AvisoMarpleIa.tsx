'use client'

import Link from 'next/link'

type Props = {
  isLight?: boolean
  className?: string
}

/**
 * Rodapé discreto dos chats com IA (não usar no chat interno entre pessoas).
 */
export function AvisoMarpleIa({ isLight = false, className = '' }: Props) {
  const color = isLight ? 'rgba(24, 33, 58, 0.5)' : 'rgba(245, 240, 230, 0.5)'

  return (
    <p
      data-testid="aviso-marple-ia"
      className={`text-center px-3 mt-1.5 mb-0 select-none ${className}`}
      style={{
        fontSize: 11,
        lineHeight: 1.35,
        color,
        background: 'transparent',
        border: 'none',
      }}
    >
      O Marple IA pode cometer erros. Revise as informações importantes.{' '}
      <Link
        href="/termos"
        className="underline-offset-2 hover:underline"
        style={{ color, textDecoration: 'none' }}
      >
        Termos
      </Link>
    </p>
  )
}
