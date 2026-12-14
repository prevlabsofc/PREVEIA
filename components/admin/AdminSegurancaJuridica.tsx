'use client'

import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Loader2, RefreshCw, Shield, XCircle } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import type { ChecklistSegurancaJuridica } from '@/lib/admin/seguranca-juridica'

type Props = { isLight?: boolean }

export function AdminSegurancaJuridica({ isLight = false }: Props) {
  const [data, setData] = useState<ChecklistSegurancaJuridica | null>(null)
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState('')

  const carregar = useCallback(async () => {
    setLoading(true)
    setErro('')
    try {
      const res = await fetch('/api/admin/seguranca-juridica')
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(body?.error || `Erro ${res.status}`)
      }
      const json = (await res.json()) as ChecklistSegurancaJuridica
      setData(json)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao carregar checklist')
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const titulo = isLight ? '#1E1E1E' : '#fff'
  const sub = isLight ? '#5E5E5E' : '#9ca3af'

  return (
    <div>
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2" style={{ color: titulo }}>
            <Shield size={20} color="#D4AF37" />
            Segurança jurídica
          </h2>
          <p className="text-sm mt-1" style={{ color: sub }}>
            Checklist das travas (F3-12) — verde ativo, vermelho falha
          </p>
        </div>
        <button
          type="button"
          onClick={() => void carregar()}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium"
          style={{
            border: '1px solid rgba(212,175,55,0.35)',
            color: '#D4AF37',
            background: 'rgba(212,175,55,0.08)',
          }}
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          Atualizar
        </button>
      </div>

      {erro && (
        <div
          className="mb-4 p-3 rounded-xl text-sm"
          style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#EF4444' }}
        >
          {erro}
        </div>
      )}

      {loading && !data && (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={28} className="animate-spin" color="#D4AF37" />
        </div>
      )}

      {data && (
        <>
          <div className="flex gap-3 mb-4 text-sm">
            <span style={{ color: '#22C55E' }}>{data.resumo.ok} ativas</span>
            <span style={{ color: sub }}>·</span>
            <span style={{ color: '#EF4444' }}>{data.resumo.falha} falhas</span>
            <span style={{ color: sub }}>·</span>
            <span style={{ color: sub }}>
              {new Date(data.geradoEm).toLocaleString('pt-BR')}
            </span>
          </div>

          <div className="space-y-2">
            {data.travas.map((t) => (
              <GlassCard key={t.id} intensity={0.35} style={{ padding: '14px 16px' }}>
                <div className="flex items-start gap-3">
                  {t.ativa ? (
                    <CheckCircle2 size={18} color="#22C55E" className="mt-0.5 flex-shrink-0" />
                  ) : (
                    <XCircle size={18} color="#EF4444" className="mt-0.5 flex-shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm" style={{ color: titulo }}>
                        {t.label}
                      </span>
                      <span
                        className="text-[10px] font-bold tracking-wide px-2 py-0.5 rounded-full"
                        style={{
                          background: t.ativa ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)',
                          color: t.ativa ? '#22C55E' : '#EF4444',
                        }}
                      >
                        {t.ativa ? 'ATIVA' : 'FALHA'}
                      </span>
                    </div>
                    <p className="text-xs mt-1 leading-relaxed" style={{ color: sub }}>
                      {t.detalhe}
                    </p>
                    {!t.ativa && t.causas && t.causas.length > 0 ? (
                      <ul className="mt-2 space-y-1 text-[11px] list-disc pl-4" style={{ color: '#FCA5A5' }}>
                        {t.causas.map((c, i) => (
                          <li key={`${t.id}-causa-${i}`}>{c}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </div>
              </GlassCard>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
