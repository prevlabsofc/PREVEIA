'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { CheckCircle2, Lock, Shield } from 'lucide-react'
import { LIMITES_POR_PLANO, normalizarPlano } from '@/lib/planos/limites'

const GOLD = '#D9A21B'
const TINTA = '#18213A'
const MUTED = '#5C6478'
const BORDER = '#E2E0D8'
const BG = '#FBF7EE'
const CARD = '#FFFFFF'

function ObrigadoInner() {
  const sp = useSearchParams()
  const plano = sp.get('plano')
  const ciclo = sp.get('ciclo')
  const tipo = sp.get('tipo')
  const nomePlano = plano
    ? LIMITES_POR_PLANO[normalizarPlano(plano)]?.nome
    : null

  return (
    <div className="flex min-h-screen flex-col" style={{ background: BG, color: TINTA }}>
      <header
        className="flex h-14 items-center justify-between px-4 sm:px-6"
        style={{
          background: CARD,
          borderBottom: `1px solid ${BORDER}`,
        }}
      >
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <img src="/logo.png" alt="Marple" className="h-8 w-8 object-contain" />
          <span className="text-[15px] font-extrabold tracking-wide">Marple</span>
        </Link>
        <div
          className="flex items-center gap-1.5 text-[12px] font-semibold"
          style={{ color: MUTED }}
        >
          <Lock size={13} color={GOLD} />
          Compra 100% segura
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center p-6">
        <div
          className="w-full max-w-md rounded-lg p-8 text-center"
          style={{
            background: CARD,
            border: `1px solid ${BORDER}`,
            boxShadow: '0 1px 2px rgba(24,33,58,0.04)',
          }}
        >
          <CheckCircle2 size={52} color={GOLD} className="mx-auto mb-4" />
          <h1 className="mb-2 text-[24px] font-black">Obrigado!</h1>
          <p className="mb-6 text-[14px]" style={{ color: MUTED }}>
            {tipo === 'pacote'
              ? 'Seu pacote extra foi creditado na cota do mês atual.'
              : nomePlano
                ? `Seu plano ${nomePlano}${ciclo === 'anual' ? ' (anual)' : ''} está ativo.`
                : 'Pagamento confirmado. Seu acesso já está liberado.'}
          </p>
          <Link
            href="/dashboard"
            className="inline-flex h-[52px] w-full items-center justify-center text-[15px] font-extrabold"
            style={{
              background: GOLD,
              color: TINTA,
              borderRadius: 4,
            }}
          >
            Ir para o Marple
          </Link>
          <p
            className="mt-4 flex items-center justify-center gap-1.5 text-[11px]"
            style={{ color: MUTED }}
          >
            <Shield size={12} color={GOLD} /> Pagamento processado com segurança
          </p>
        </div>
      </main>
    </div>
  )
}

export default function ObrigadoPage() {
  return (
    <Suspense
      fallback={
        <div
          className="flex min-h-screen items-center justify-center"
          style={{ background: BG }}
        >
          Carregando…
        </div>
      }
    >
      <ObrigadoInner />
    </Suspense>
  )
}
