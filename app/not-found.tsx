import Link from 'next/link'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Página não encontrada | Marple',
  robots: { index: false, follow: false },
}

/**
 * 404 em português — funciona logado e deslogado (rota raiz do App Router).
 */
export default function NotFound() {
  return (
    <main
      className="min-h-screen flex flex-col items-center justify-center px-6"
      style={{
        background:
          'radial-gradient(1200px 600px at 50% -10%, rgba(212,175,55,0.12), transparent 55%), #0A0800',
        color: '#F5F3EA',
      }}
    >
      <p
        className="text-xs font-bold tracking-[0.2em] uppercase mb-4"
        style={{ color: '#D4AF37' }}
      >
        Marple
      </p>
      <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-center mb-3">
        Página não encontrada
      </h1>
      <p
        className="text-sm text-center max-w-md mb-8 leading-relaxed"
        style={{ color: '#A3A3A3' }}
      >
        O endereço que você abriu não existe ou foi movido. Volte ao início para
        continuar.
      </p>
      <Link
        href="/"
        className="inline-flex items-center justify-center px-6 py-3 rounded-xl text-sm font-bold"
        style={{
          background: 'linear-gradient(135deg, #D4AF37, #F0D060)',
          color: '#1A1408',
        }}
      >
        Voltar ao início
      </Link>
    </main>
  )
}
