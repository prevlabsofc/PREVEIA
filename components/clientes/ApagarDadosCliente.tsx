'use client'

import { useState } from 'react'
import { Loader2, Trash2 } from 'lucide-react'
import { showToast } from '@/lib/ui/toast'

type Props = {
  clientId: string
  clientName?: string | null
  isLight: boolean
  onConcluido?: () => void
}

export function ApagarDadosCliente({
  clientId,
  clientName,
  isLight,
  onConcluido,
}: Props) {
  const [aberto, setAberto] = useState(false)
  const [passo, setPasso] = useState<1 | 2>(1)
  const [c1, setC1] = useState('')
  const [c2, setC2] = useState('')
  const [busy, setBusy] = useState(false)

  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#888'
  const inputStyle = {
    background: isLight ? '#F7F3EA' : 'rgba(0,0,0,0.35)',
    border: '1px solid rgba(220,80,80,0.45)',
    color: title,
  } as const

  function fechar() {
    setAberto(false)
    setPasso(1)
    setC1('')
    setC2('')
  }

  async function executar() {
    setBusy(true)
    try {
      const res = await fetch('/api/lgpd/apagar-cliente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId,
          confirmacao1: c1.trim(),
          confirmacao2: c2.trim(),
        }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        resumo?: {
          anexosRegistro?: number
          documentos?: number
          resumosIa?: number
        }
      }
      if (!res.ok) {
        showToast(json.error || 'Falha ao apagar dados', 'erro')
        return
      }
      showToast(
        `Dados apagados: ${json.resumo?.anexosRegistro ?? 0} anexos, ${json.resumo?.documentos ?? 0} docs, ${json.resumo?.resumosIa ?? 0} resumos.`,
        'ok',
      )
      fechar()
      onConcluido?.()
    } catch {
      showToast('Falha de rede', 'erro')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4">
      {!aberto ? (
        <button
          type="button"
          onClick={() => setAberto(true)}
          className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all hover:bg-red-500/10"
          style={{ border: '1px solid rgba(220,80,80,0.45)', color: '#e07070' }}
        >
          <Trash2 size={15} /> Apagar dados deste cliente
        </button>
      ) : (
        <div
          className="rounded-2xl p-4 space-y-3"
          style={{
            border: '1px solid rgba(220,80,80,0.4)',
            background: isLight ? 'rgba(220,80,80,0.04)' : 'rgba(220,80,80,0.08)',
          }}
        >
          <h4 className="font-bold text-sm" style={{ color: title }}>
            Exclusão LGPD — {clientName || 'cliente'}
          </h4>
          <p className="text-xs leading-relaxed" style={{ color: muted }}>
            Remove anexos (Storage), resumos de IA, histórico de IA ligado ao
            cliente e documentos <strong>não assinados</strong>. Documentos
            assinados/aceitos são preservados. A ação é registrada (quem, quando
            e o quê).
          </p>

          {passo === 1 ? (
            <>
              <label className="block text-xs" style={{ color: muted }}>
                Digite exatamente: <code>APAGAR DADOS</code>
                <input
                  value={c1}
                  onChange={(e) => setC1(e.target.value)}
                  className="mt-1 w-full rounded-xl px-3 py-2 text-sm"
                  style={inputStyle}
                  autoComplete="off"
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={fechar}
                  className="rounded-xl px-3 py-2 text-xs"
                  style={{ color: muted }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={c1.trim() !== 'APAGAR DADOS'}
                  onClick={() => setPasso(2)}
                  className="rounded-xl px-3 py-2 text-xs font-bold"
                  style={{
                    background:
                      c1.trim() === 'APAGAR DADOS'
                        ? 'rgba(220,80,80,0.85)'
                        : 'rgba(128,128,128,0.3)',
                    color: '#fff',
                  }}
                >
                  Continuar
                </button>
              </div>
            </>
          ) : (
            <>
              <label className="block text-xs" style={{ color: muted }}>
                Confirmação final — digite: <code>CONFIRMO EXCLUSAO</code>
                <input
                  value={c2}
                  onChange={(e) => setC2(e.target.value)}
                  className="mt-1 w-full rounded-xl px-3 py-2 text-sm"
                  style={inputStyle}
                  autoComplete="off"
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPasso(1)}
                  className="rounded-xl px-3 py-2 text-xs"
                  style={{ color: muted }}
                >
                  Voltar
                </button>
                <button
                  type="button"
                  disabled={busy || c2.trim() !== 'CONFIRMO EXCLUSAO'}
                  onClick={() => void executar()}
                  className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold"
                  style={{
                    background:
                      c2.trim() === 'CONFIRMO EXCLUSAO'
                        ? 'rgba(180,40,40,0.95)'
                        : 'rgba(128,128,128,0.3)',
                    color: '#fff',
                  }}
                >
                  {busy ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Trash2 size={14} />
                  )}
                  Apagar definitivamente
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
