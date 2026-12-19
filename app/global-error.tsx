'use client'

import { ErroGlobalFallback } from '@/components/erros/ErroGlobalFallback'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0 }}>
        <ErroGlobalFallback error={error} reset={reset} />
      </body>
    </html>
  )
}
