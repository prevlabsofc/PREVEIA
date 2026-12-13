'use client'

import { useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { showToast } from '@/lib/ui/toast'

type Props = {
  clientId: string
  clientName?: string | null
  isLight: boolean
}

export function ExportarDadosCliente({ clientId, clientName, isLight }: Props) {
  const [busy, setBusy] = useState(false)
  const muted = isLight ? '#5E5E5E' : '#888'
  const title = isLight ? '#1E1E1E' : '#fff'

  async function baixar() {
    setBusy(true)
    try {
      const res = await fetch(
        `/api/lgpd/exportar-cliente?clientId=${encodeURIComponent(clientId)}`,
      )
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        pacote?: unknown
      }
      if (!res.ok || !json.ok || !json.pacote) {
        showToast(json.error || 'Falha ao exportar', 'erro')
        return
      }
      const blob = new Blob([JSON.stringify(json.pacote, null, 2)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      const slug = (clientName || 'cliente')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 40)
      a.href = url
      a.download = `export-lgpd-${slug || 'cliente'}.json`
      a.click()
      URL.revokeObjectURL(url)
      showToast('Arquivo baixado', 'ok')
    } catch {
      showToast('Falha de rede', 'erro')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => void baixar()}
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50"
        style={{
          border: '1px solid rgba(212,175,55,0.4)',
          color: title,
        }}
      >
        {busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
        Exportar dados deste cliente
      </button>
      <p className="text-[11px] mt-1.5" style={{ color: muted }}>
        Gera um JSON com cadastro, lista de documentos e anexos (dados fictícios em testes).
      </p>
    </div>
  )
}
