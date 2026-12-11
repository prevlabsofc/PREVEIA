'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, GitMerge, Loader2, X } from 'lucide-react'
import {
  escolherPrincipalPadrao,
  type GrupoDuplicadoCpf,
} from '@/lib/clientes-cpf'
import { useEscapeKey } from '@/lib/use-escape-key'

type Props = {
  isLight?: boolean
  onMerged?: () => void
}

export function ClientesDuplicadosBanner({ isLight = false, onMerged }: Props) {
  const [grupos, setGrupos] = useState<GrupoDuplicadoCpf[]>([])
  const [loading, setLoading] = useState(true)
  const [grupoAtivo, setGrupoAtivo] = useState<GrupoDuplicadoCpf | null>(null)
  const [principalId, setPrincipalId] = useState<string | null>(null)
  const [mesclando, setMesclando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/clientes/duplicados', { cache: 'no-store' })
      if (!res.ok) {
        setGrupos([])
        return
      }
      const data = (await res.json()) as { grupos?: GrupoDuplicadoCpf[] }
      setGrupos(Array.isArray(data.grupos) ? data.grupos : [])
    } catch {
      setGrupos([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEscapeKey(Boolean(grupoAtivo) && !mesclando, () => setGrupoAtivo(null))

  function abrirMescla(g: GrupoDuplicadoCpf) {
    setErro(null)
    setGrupoAtivo(g)
    setPrincipalId(escolherPrincipalPadrao(g.clientes))
  }

  async function confirmarMescla() {
    if (!grupoAtivo || !principalId) return
    const duplicados = grupoAtivo.clientes.map((c) => c.id).filter((id) => id !== principalId)
    if (!duplicados.length) return

    setMesclando(true)
    setErro(null)
    try {
      const res = await fetch('/api/clientes/mesclar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ principal_id: principalId, duplicado_ids: duplicados }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErro(String(data?.detalhe || data?.error || 'Não foi possível mesclar'))
        return
      }
      setGrupoAtivo(null)
      await carregar()
      onMerged?.()
    } catch {
      setErro('Falha de rede ao mesclar')
    } finally {
      setMesclando(false)
    }
  }

  if (loading || grupos.length === 0) return null

  const texto = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'

  return (
    <>
      <div
        className="mb-4 rounded-2xl px-4 py-3"
        style={{
          background: 'rgba(245,158,11,0.08)',
          border: '1px solid rgba(245,158,11,0.35)',
        }}
      >
        <div className="flex items-start gap-3">
          <AlertTriangle size={18} color="#F59E0B" className="flex-shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold" style={{ color: texto }}>
              Clientes com CPF duplicado no escritório
            </p>
            <p className="text-xs mt-1" style={{ color: muted }}>
              Encontramos {grupos.length} grupo{grupos.length > 1 ? 's' : ''} com o mesmo CPF.
              Mesclar mantém documentos e histórico no cliente principal.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {grupos.map((g) => (
                <button
                  key={`${g.office_id}-${g.cpf_digits}`}
                  type="button"
                  onClick={() => abrirMescla(g)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-opacity hover:opacity-90"
                  style={{
                    background: 'rgba(212,175,55,0.15)',
                    border: '1px solid rgba(212,175,55,0.35)',
                    color: '#D4AF37',
                  }}
                >
                  <GitMerge size={13} />
                  Mesclar CPF {g.cpf_mascarado} ({g.clientes.length})
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {grupoAtivo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)' }}
          onClick={() => {
            if (!mesclando) setGrupoAtivo(null)
          }}
        >
          <div
            className="w-full max-w-lg rounded-2xl p-5 max-h-[90vh] overflow-y-auto"
            style={{
              background: isLight ? '#fff' : '#0A0A0A',
              border: '1px solid rgba(212,175,55,0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-bold" style={{ color: texto }}>
                Mesclar clientes
              </h2>
              <button
                type="button"
                disabled={mesclando}
                onClick={() => setGrupoAtivo(null)}
                className="p-1.5 rounded-lg"
                style={{ color: muted }}
                aria-label="Fechar"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs mb-4" style={{ color: muted }}>
              CPF {grupoAtivo.cpf_mascarado}. Escolha o cliente principal — documentos, notas,
              processos e tarefas dos demais serão reatribuídos a ele. Os duplicados serão removidos.
            </p>

            <div className="space-y-2 mb-4">
              {grupoAtivo.clientes.map((c) => {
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
                      border: `1px solid ${ativo ? 'rgba(212,175,55,0.4)' : isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)'}`,
                    }}
                  >
                    <input
                      type="radio"
                      name="principal"
                      checked={ativo}
                      onChange={() => setPrincipalId(c.id)}
                      className="mt-1"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold truncate" style={{ color: texto }}>
                        {c.name || 'Sem nome'}
                        {ativo ? (
                          <span className="ml-2 text-[10px] font-bold" style={{ color: '#D4AF37' }}>
                            Principal
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: muted }}>
                        Criado em{' '}
                        {c.created_at
                          ? new Date(c.created_at).toLocaleDateString('pt-BR')
                          : '—'}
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

            {erro && (
              <p className="text-xs mb-3" style={{ color: '#EF4444' }}>
                {erro}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={mesclando}
                onClick={() => setGrupoAtivo(null)}
                className="px-4 py-2 rounded-xl text-sm"
                style={{ border: '1px solid rgba(255,255,255,0.1)', color: muted }}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={mesclando || !principalId}
                onClick={() => void confirmarMescla()}
                className="btn-gold inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold"
              >
                {mesclando ? <Loader2 size={14} className="animate-spin" /> : <GitMerge size={14} />}
                Confirmar mescla
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

/** Aviso inline no formulário de cadastro quando CPF já existe. */
export function AvisoCpfDuplicado({
  clienteId,
  clienteNome,
  isLight = false,
  onDismiss,
}: {
  clienteId: string
  clienteNome?: string | null
  isLight?: boolean
  onDismiss?: () => void
}) {
  return (
    <div
      className="rounded-xl px-3 py-2.5 flex items-start gap-2"
      style={{
        background: 'rgba(239,68,68,0.08)',
        border: '1px solid rgba(239,68,68,0.3)',
      }}
    >
      <AlertTriangle size={14} color="#EF4444" className="flex-shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-bold" style={{ color: '#EF4444' }}>
          Já existe um cliente com este CPF
        </p>
        {clienteNome ? (
          <p className="text-[11px] mt-0.5" style={{ color: isLight ? '#5E5E5E' : '#9ca3af' }}>
            {clienteNome}
          </p>
        ) : null}
        <Link
          href={`/clientes/${clienteId}`}
          className="inline-block mt-2 text-[11px] font-bold hover:underline"
          style={{ color: '#D4AF37' }}
        >
          Abrir ficha
        </Link>
      </div>
      {onDismiss ? (
        <button type="button" onClick={onDismiss} className="p-0.5" style={{ color: '#888' }} aria-label="Fechar aviso">
          <X size={12} />
        </button>
      ) : null}
    </div>
  )
}
