'use client'

import { useEffect, useState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'

function Conteudo() {
  const params = useSearchParams()
  const token = params.get('t') || ''
  const [status, setStatus] = useState<'idle' | 'loading' | 'ok' | 'erro'>('idle')
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (!token) {
      setStatus('erro')
      setMsg('Link inválido ou incompleto.')
      return
    }
    let cancelled = false
    ;(async () => {
      setStatus('loading')
      try {
        const res = await fetch('/api/lembretes/descadastrar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        })
        const data = await res.json().catch(() => ({}))
        if (cancelled) return
        if (!res.ok) {
          setStatus('erro')
          setMsg(data.error || 'Não foi possível descadastrar.')
          return
        }
        setStatus('ok')
        setMsg('Pronto. Você não receberá mais lembretes de ativação.')
      } catch {
        if (!cancelled) {
          setStatus('erro')
          setMsg('Falha de rede. Tente novamente.')
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [token])

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#F7F3EA',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        fontFamily: 'Georgia, serif',
      }}
    >
      <div
        style={{
          maxWidth: 420,
          width: '100%',
          background: '#FFFBF4',
          borderRadius: 16,
          border: '1px solid rgba(24,33,58,0.08)',
          padding: 32,
          textAlign: 'center',
        }}
      >
        <Image src="/logo.png" alt="Marple" width={48} height={48} style={{ margin: '0 auto' }} />
        <h1 style={{ color: '#18213A', fontSize: 22, margin: '16px 0 8px' }}>
          <span style={{ color: '#18213A' }}>Mar</span>
          <span style={{ color: '#D9A21B' }}>ple</span>
        </h1>
        <p style={{ color: '#18213A', fontSize: 15, lineHeight: 1.6, margin: '16px 0' }}>
          {status === 'loading' && 'Processando…'}
          {status === 'ok' && msg}
          {status === 'erro' && msg}
          {status === 'idle' && 'Aguarde…'}
        </p>
        {status === 'ok' && (
          <p style={{ color: 'rgba(24,33,58,0.55)', fontSize: 13, marginBottom: 20 }}>
            E-mails de conta e segurança continuam normais. Você pode reativar em Ajustes →
            Notificações.
          </p>
        )}
        <Link
          href="/login"
          style={{
            display: 'inline-block',
            background: '#D9A21B',
            color: '#18213A',
            fontWeight: 700,
            padding: '12px 24px',
            borderRadius: 12,
            textDecoration: 'none',
            fontFamily: 'Arial, sans-serif',
            fontSize: 14,
          }}
        >
          Ir para o Marple
        </Link>
      </div>
    </div>
  )
}

export default function DescadastrarLembretesPage() {
  return (
    <Suspense
      fallback={
        <div style={{ minHeight: '100vh', background: '#F7F3EA' }} />
      }
    >
      <Conteudo />
    </Suspense>
  )
}
