'use client'

import { useMemo, useState } from 'react'
import { ArrowRightLeft, Loader2 } from 'lucide-react'
import { useOfficeScope } from '@/components/office/OfficeProvider'

type Props = {
  clientId: string
  officeId: string | null
  podeMover: boolean
  isLight?: boolean
  onMoved?: (destinoId: string) => void
}

export function MoverClienteEscritorio({
  clientId,
  officeId,
  podeMover,
  isLight = false,
  onMoved,
}: Props) {
  const { accessible } = useOfficeScope()
  const [destino, setDestino] = useState('')
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState('')

  const destinos = useMemo(
    () => accessible.filter((o) => o.id !== officeId),
    [accessible, officeId],
  )

  if (!podeMover || destinos.length === 0) return null

  const text = isLight ? '#18213A' : '#fff'
  const muted = isLight ? '#6B6457' : '#999'

  async function confirmar() {
    if (!destino) return
    setSaving(true)
    setErro('')
    setOk('')
    try {
      const res = await fetch(`/api/clientes/${clientId}/mover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ destino_office_id: destino }),
      })
      const json = await res.json()
      if (!res.ok) {
        const mapa: Record<string, string> = {
          sem_permissao: 'Sem permissão para mover clientes.',
          cpf_duplicado_destino: 'Já existe este CPF no escritório de destino.',
          sem_acesso: 'Sem acesso ao escritório de origem ou destino.',
        }
        setErro(mapa[json.error] || json.detalhe || 'Não foi possível mover.')
        return
      }
      setOk('Cliente movido. O histórico foi atualizado.')
      setOpen(false)
      onMoved?.(destino)
    } catch {
      setErro('Falha de rede ao mover.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-2">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all hover:opacity-90"
          style={{
            background: isLight ? 'rgba(24,33,58,0.05)' : 'rgba(212,175,55,0.1)',
            border: isLight ? '1px solid #EADFC4' : '1px solid rgba(212,175,55,0.3)',
            color: isLight ? '#18213A' : '#D4AF37',
          }}
        >
          <ArrowRightLeft size={14} /> Mover para…
        </button>
      ) : (
        <div
          className="p-3 rounded-xl space-y-2"
          style={{
            background: isLight ? '#FFF9EC' : 'rgba(255,255,255,0.03)',
            border: isLight ? '1px solid #EADFC4' : '1px solid rgba(212,175,55,0.25)',
          }}
        >
          <div className="text-xs font-bold" style={{ color: text }}>
            Mover para outro escritório
          </div>
          <select
            value={destino}
            onChange={(e) => setDestino(e.target.value)}
            className="w-full h-10 px-3 rounded-lg text-sm outline-none"
            style={{
              background: isLight ? '#fff' : '#1a1a16',
              color: text,
              border: isLight ? '1px solid #EDEDED' : '1px solid #333',
            }}
          >
            <option value="">Selecione o destino…</option>
            {destinos.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nome || 'Escritório'}
                {o.parent_office_id ? ' (filial)' : o.is_matriz ? ' (matriz)' : ''}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!destino || saving}
              onClick={() => void confirmar()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg,#D4AF37,#F0D060)', color: '#000' }}
            >
              {saving ? <Loader2 size={13} className="animate-spin" /> : null}
              Confirmar
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                setErro('')
              }}
              className="px-3 py-2 rounded-lg text-xs font-medium"
              style={{ color: muted }}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
      {erro && (
        <p className="text-[11px] font-medium" style={{ color: '#EF4444' }}>
          {erro}
        </p>
      )}
      {ok && (
        <p className="text-[11px] font-medium" style={{ color: '#22C55E' }}>
          {ok}
        </p>
      )}
    </div>
  )
}
