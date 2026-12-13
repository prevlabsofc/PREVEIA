'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { TERMOS_VERSAO_ATUAL } from '@/lib/lgpd/constantes'
import { precisaReaceitarTermos } from '@/lib/lgpd/termos-cliente'

type Estado = {
  precisa: boolean
  versaoAtual: string
  versaoAceita: string | null
  migrationPendente?: boolean
}

/**
 * Bloqueia o dashboard até o advogado reaceitar Termos + DPA quando a versão muda.
 */
export function ReaceiteTermosModal() {
  const [estado, setEstado] = useState<Estado | null>(null)
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aceito, setAceito] = useState(false)

  const carregar = useCallback(async () => {
    try {
      const res = await fetch('/api/lgpd/aceite-termos')
      if (res.status === 401) return
      const json = (await res.json().catch(() => ({}))) as {
        versaoAtual?: string
        versaoAceita?: string | null
        precisaReaceitar?: boolean
        migrationPendente?: boolean
      }
      if (json.migrationPendente) return
      const versaoAtual = json.versaoAtual || TERMOS_VERSAO_ATUAL
      const versaoAceita = json.versaoAceita ?? null
      const precisa =
        json.precisaReaceitar === true ||
        precisaReaceitarTermos(versaoAceita, versaoAtual)
      if (precisa) {
        setEstado({
          precisa: true,
          versaoAtual,
          versaoAceita,
        })
      }
    } catch {
      /* silencioso */
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  if (!estado?.precisa) return null

  async function confirmar() {
    if (!aceito) return
    setBusy(true)
    setErro(null)
    try {
      const res = await fetch('/api/lgpd/aceite-termos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ versao: estado?.versaoAtual || TERMOS_VERSAO_ATUAL }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
      }
      if (!res.ok || !json.ok) {
        setErro(json.error || 'Não foi possível registrar o aceite.')
        return
      }
      setEstado(null)
    } catch {
      setErro('Falha de rede.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.55)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="reaceite-titulo"
      data-testid="reaceite-termos-modal"
    >
      <div
        className="w-full max-w-md rounded-2xl p-5"
        style={{
          background: '#16181D',
          border: '1px solid rgba(212,175,55,0.3)',
        }}
      >
        <h2 id="reaceite-titulo" className="text-white font-bold text-lg mb-2">
          Atualizamos os Termos
        </h2>
        <p className="text-sm leading-relaxed mb-3" style={{ color: '#aaa' }}>
          A versão vigente é {estado.versaoAtual}
          {estado.versaoAceita ? ` (você aceitou ${estado.versaoAceita})` : ''}.
          Para continuar, aceite os Termos, a Política de Privacidade e o Acordo
          de Tratamento de Dados (DPA).
        </p>
        <p className="text-[11px] mb-4" style={{ color: '#888' }}>
          Minuta — validar com advogado antes de cobrar clientes.
        </p>
        <label className="flex items-start gap-2 mb-4 cursor-pointer">
          <input
            type="checkbox"
            checked={aceito}
            onChange={(e) => setAceito(e.target.checked)}
            style={{ marginTop: 3, accentColor: '#D4AF37' }}
          />
          <span className="text-xs" style={{ color: '#ccc' }}>
            Li e aceito os{' '}
            <Link href="/termos" target="_blank" style={{ color: '#D4AF37' }}>
              Termos
            </Link>
            , a{' '}
            <Link href="/privacidade" target="_blank" style={{ color: '#D4AF37' }}>
              Privacidade
            </Link>{' '}
            e o{' '}
            <Link href="/termos#dpa" target="_blank" style={{ color: '#D4AF37' }}>
              DPA
            </Link>
            .
          </span>
        </label>
        {erro && (
          <p className="text-xs mb-3" style={{ color: '#F87171' }}>
            {erro}
          </p>
        )}
        <button
          type="button"
          disabled={!aceito || busy}
          onClick={() => void confirmar()}
          className="w-full py-2.5 rounded-xl text-sm font-bold disabled:opacity-40"
          style={{ background: '#D4AF37', color: '#18213A' }}
        >
          {busy ? 'Registrando…' : 'Aceitar e continuar'}
        </button>
      </div>
    </div>
  )
}
