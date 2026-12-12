'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { GitMerge, Loader2 } from 'lucide-react'
import { LargeModal } from '@/components/ui/LargeModal'
import {
  escolherPrincipalPadrao,
  type ClienteCpfResumo,
} from '@/lib/clientes-cpf'
import { cpfParcialMeio, nomeTitleCase } from '@/lib/cliente-combobox'
import { fetchJson, mensagemErroApi } from '@/lib/http'
import { createClientComponentClient } from '@/lib/supabase/client'

type Props = {
  open: boolean
  onClose: () => void
  isLight?: boolean
  /** Clientes do grupo (mesmo CPF). */
  clientes: ClienteCpfResumo[]
  onMerged?: (principalId: string) => void
}

export function MesclarDuplicadosModal({
  open,
  onClose,
  isLight = false,
  clientes,
  onMerged,
}: Props) {
  const texto = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const [principalId, setPrincipalId] = useState<string | null>(null)
  const [mesclando, setMesclando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setErro(null)
    setPrincipalId(escolherPrincipalPadrao(clientes))
  }, [open, clientes])

  async function confirmar() {
    if (!principalId) return
    const duplicados = clientes.map((c) => c.id).filter((id) => id !== principalId)
    if (!duplicados.length) return

    setMesclando(true)
    setErro(null)
    try {
      const supabase = createClientComponentClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()
      const token = session?.access_token

      const result = await fetchJson<Record<string, unknown>>('/api/clientes/mesclar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ principal_id: principalId, duplicado_ids: duplicados }),
        toast: false,
        friendlyError: 'Não foi possível mesclar os clientes.',
      })
      if (!result.ok) {
        setErro(
          result.data
            ? mensagemErroApi(result.data, result.error.friendlyMessage)
            : result.error.friendlyMessage,
        )
        return
      }
      onMerged?.(principalId)
      onClose()
    } catch {
      setErro('Falha de rede ao mesclar')
    } finally {
      setMesclando(false)
    }
  }

  const cpfLabel = clientes[0]?.cpf ? cpfParcialMeio(clientes[0].cpf) : ''

  return (
    <LargeModal
      open={open}
      onClose={() => {
        if (!mesclando) onClose()
      }}
      title="Mesclar clientes"
      isLight={isLight}
      footer={(requestClose) => (
        <>
          <button
            type="button"
            disabled={mesclando}
            onClick={requestClose}
            className="h-11 rounded-xl px-4 text-sm"
            style={{ border: '1px solid rgba(255,255,255,0.1)', color: muted }}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={mesclando || !principalId}
            onClick={() => void confirmar()}
            className="btn-gold inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold"
          >
            {mesclando ? <Loader2 size={14} className="animate-spin" /> : <GitMerge size={14} />}
            Confirmar mescla
          </button>
        </>
      )}
    >
      <p className="text-xs mb-4" style={{ color: muted }}>
        {cpfLabel ? `CPF ${cpfLabel}. ` : ''}
        Escolha o cliente principal — documentos, notas, processos e tarefas dos demais serão
        reatribuídos a ele. Os duplicados serão removidos.
      </p>

      <div className="space-y-2 mb-4">
        {clientes.map((c) => {
          const ativo = principalId === c.id
          return (
            <label
              key={c.id}
              className="flex items-start gap-3 p-3 rounded-xl cursor-pointer"
              style={{
                background: ativo
                  ? 'rgba(212,175,55,0.1)'
                  : isLight
                    ? '#F8F8F8'
                    : 'rgba(255,255,255,0.03)',
                border: `1px solid ${
                  ativo
                    ? 'rgba(212,175,55,0.4)'
                    : isLight
                      ? '#EDEDED'
                      : 'rgba(255,255,255,0.06)'
                }`,
              }}
            >
              <input
                type="radio"
                name="principal-combobox"
                checked={ativo}
                onChange={() => setPrincipalId(c.id)}
                className="mt-1"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold truncate" style={{ color: texto }}>
                  {nomeTitleCase(c.name) || 'Sem nome'}
                  {ativo ? (
                    <span className="ml-2 text-[10px] font-bold" style={{ color: '#D4AF37' }}>
                      Principal
                    </span>
                  ) : null}
                </div>
                <Link
                  href={`/clientes/${c.id}`}
                  className="text-[11px] font-medium hover:underline"
                  style={{ color: '#D4AF37' }}
                  onClick={(e) => e.stopPropagation()}
                >
                  Abrir ficha
                </Link>
              </div>
            </label>
          )
        })}
      </div>

      {erro ? (
        <p className="text-xs mb-3" style={{ color: '#EF4444' }}>
          {erro}
        </p>
      ) : null}
    </LargeModal>
  )
}
