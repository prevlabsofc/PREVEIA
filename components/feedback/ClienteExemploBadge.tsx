'use client'

import { useState } from 'react'
import { Loader2, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'

type Props = {
  clientId: string
  isExemplo?: boolean | null
  isLight?: boolean
  /** Se true, mostra botão Apagar exemplo */
  podeApagar?: boolean
  onApagado?: () => void
}

export function ClienteExemploBadge({
  clientId,
  isExemplo,
  isLight = false,
  podeApagar = true,
  onApagado,
}: Props) {
  const router = useRouter()
  const [apagando, setApagando] = useState(false)
  const [erro, setErro] = useState('')

  if (!isExemplo) return null

  async function apagar() {
    if (apagando) return
    const ok = window.confirm(
      'Apagar o cliente de exemplo e os documentos fictícios? Esta ação não pode ser desfeita.',
    )
    if (!ok) return
    setApagando(true)
    setErro('')
    try {
      const res = await fetch('/api/feedback/cliente-exemplo', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: clientId }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        setErro(data.error || 'Não foi possível apagar.')
        return
      }
      onApagado?.()
      router.push('/clientes')
      router.refresh()
    } catch {
      setErro('Falha de rede.')
    } finally {
      setApagando(false)
    }
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span
        className="text-[10px] px-2 py-0.5 rounded-full font-bold tracking-wide uppercase"
        style={{
          background: isLight ? 'rgba(168,119,15,0.12)' : 'rgba(212,175,55,0.15)',
          color: '#D4AF37',
          border: '1px solid rgba(212,175,55,0.35)',
        }}
      >
        Exemplo
      </span>
      {podeApagar && (
        <button
          type="button"
          onClick={() => void apagar()}
          disabled={apagando}
          className="inline-flex items-center gap-1 text-[10px] px-2 py-1 rounded-lg font-medium disabled:opacity-50"
          style={{
            color: isLight ? '#B91C1C' : '#F87171',
            border: isLight
              ? '1px solid rgba(185,28,28,0.25)'
              : '1px solid rgba(248,113,113,0.3)',
          }}
        >
          {apagando ? (
            <Loader2 size={11} className="animate-spin" />
          ) : (
            <Trash2 size={11} />
          )}
          Apagar exemplo
        </button>
      )}
      {erro && (
        <span className="text-[10px]" style={{ color: '#EF4444' }}>
          {erro}
        </span>
      )}
    </div>
  )
}
