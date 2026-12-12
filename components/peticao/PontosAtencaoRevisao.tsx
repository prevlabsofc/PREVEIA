'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Loader2, RefreshCw, ShieldAlert } from 'lucide-react'
import { createBrowserClient } from '@supabase/ssr'
import {
  AVISO_RESPONSABILIDADE_IA,
  extrairPontosAtencao,
  labelGravidade,
  normalizarRevisaoStatus,
  revisaoEmAndamento,
  type PontoAtencaoRevisao,
  type RevisaoStatus,
} from '@/lib/documento-revisao'
import type { Database } from '@/lib/supabase/database.types'

type Props = {
  documentId?: string | null
  /** Status inicial (evita flash). */
  revisaoStatus?: RevisaoStatus | null
  isLight?: boolean
  className?: string
  /** Notifica o pai quando o status muda (ex.: liberar download). */
  onStatusChange?: (status: RevisaoStatus | null, pontos: PontoAtencaoRevisao[]) => void
}

const COR_GRAVIDADE: Record<string, string> = {
  critica: '#dc2626',
  alta: '#ea580c',
  media: '#ca8a04',
  baixa: '#64748b',
}

/**
 * Painel de pontos de atenção da revisão pós-geração (Prompt M).
 * Faz polling enquanto `em_revisao` / `pendente`.
 */
export function PontosAtencaoRevisao({
  documentId = null,
  revisaoStatus: statusProp = null,
  isLight = false,
  className = '',
  onStatusChange,
}: Props) {
  const [status, setStatus] = useState<RevisaoStatus | null>(statusProp)
  const [pontos, setPontos] = useState<PontoAtencaoRevisao[]>([])
  const [loading, setLoading] = useState(Boolean(documentId))
  const [retrying, setRetrying] = useState(false)
  const [destaque, setDestaque] = useState(false)

  const aplicar = useCallback(
    (nextStatus: RevisaoStatus | null, nextPontos: PontoAtencaoRevisao[]) => {
      setStatus((prev) => {
        if (
          prev &&
          revisaoEmAndamento(prev) &&
          nextStatus &&
          !revisaoEmAndamento(nextStatus)
        ) {
          setDestaque(true)
        }
        return nextStatus
      })
      setPontos(nextPontos)
      onStatusChange?.(nextStatus, nextPontos)
    },
    [onStatusChange],
  )

  const carregar = useCallback(async () => {
    if (!documentId) {
      setLoading(false)
      return
    }
    try {
      const supabase = createBrowserClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      )
      const { data, error } = await supabase
        .from('documents')
        .select('revisao_status, revisao_pontos, form_data')
        .eq('id', documentId)
        .maybeSingle()

      if (error) {
        if (/revisao_pontos/i.test(error.message)) {
          const fb = await supabase
            .from('documents')
            .select('revisao_status, form_data')
            .eq('id', documentId)
            .maybeSingle()
          if (fb.data) {
            aplicar(
              normalizarRevisaoStatus(fb.data.revisao_status),
              extrairPontosAtencao({ formData: fb.data.form_data }),
            )
          }
          return
        }
        if (/revisao_status/i.test(error.message)) {
          aplicar('revisado', [])
          return
        }
        return
      }
      if (!data) return
      aplicar(
        normalizarRevisaoStatus(data.revisao_status),
        extrairPontosAtencao({
          revisaoPontos: data.revisao_pontos,
          formData: data.form_data,
        }),
      )
    } finally {
      setLoading(false)
    }
  }, [documentId, aplicar])

  useEffect(() => {
    if (statusProp) setStatus(statusProp)
  }, [statusProp])

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEffect(() => {
    if (!documentId || !revisaoEmAndamento(status)) return
    const id = window.setInterval(() => {
      void carregar()
    }, 2500)
    return () => window.clearInterval(id)
  }, [documentId, status, carregar])

  useEffect(() => {
    if (!destaque) return
    const t = window.setTimeout(() => setDestaque(false), 8000)
    return () => window.clearTimeout(t)
  }, [destaque])

  async function tentarDeNovo() {
    if (!documentId) return
    setRetrying(true)
    try {
      const res = await fetch('/api/revisao-documento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId }),
      })
      if (res.ok) {
        aplicar('em_revisao', [])
        void carregar()
      }
    } finally {
      setRetrying(false)
    }
  }

  if (!documentId) return null

  const emAndamento = revisaoEmAndamento(status)
  const erro = status === 'erro'
  const mostrarPontos = status === 'revisado' && pontos.length > 0

  if (!loading && !emAndamento && !erro && !mostrarPontos && status !== 'revisado') {
    return null
  }

  const border = destaque
    ? '1px solid rgba(234,179,8,0.75)'
    : isLight
      ? '1px solid #E5E5E5'
      : '1px solid rgba(212,175,55,0.25)'
  const bg = destaque
    ? 'rgba(234,179,8,0.12)'
    : isLight
      ? '#FAFAFA'
      : 'rgba(255,255,255,0.03)'

  return (
    <div
      className={`rounded-xl p-3 mt-2 ${className}`}
      style={{ border, background: bg }}
      role="region"
      aria-label="Pontos de atenção da revisão"
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          {emAndamento ? (
            <Loader2 size={14} className="animate-spin flex-shrink-0" color="#D4AF37" />
          ) : (
            <ShieldAlert size={14} className="flex-shrink-0" color="#D4AF37" />
          )}
          <div className="min-w-0">
            <p
              className="text-xs font-semibold"
              style={{ color: isLight ? '#333' : '#E8E8E8' }}
            >
              {emAndamento
                ? 'Revisão em andamento…'
                : erro
                  ? 'Revisão com erro'
                  : pontos.length
                    ? `Pontos de atenção (${pontos.length})`
                    : 'Revisão concluída'}
            </p>
            {destaque && !emAndamento ? (
              <p className="text-[10px] mt-0.5" style={{ color: '#ca8a04' }}>
                Revisão finalizada — confira os avisos abaixo.
              </p>
            ) : null}
          </div>
        </div>
        {erro ? (
          <button
            type="button"
            onClick={() => void tentarDeNovo()}
            disabled={retrying}
            className="text-[11px] px-2 py-1 rounded-lg flex items-center gap-1"
            style={{ border: '1px solid rgba(212,175,55,0.4)', color: '#D4AF37' }}
          >
            {retrying ? (
              <Loader2 size={11} className="animate-spin" />
            ) : (
              <RefreshCw size={11} />
            )}
            Tentar de novo
          </button>
        ) : null}
      </div>

      {mostrarPontos ? (
        <ul className="flex flex-col gap-2 max-h-64 overflow-y-auto">
          {pontos.map((p) => (
            <li
              key={p.id}
              className="rounded-lg px-2.5 py-2 text-[11px] leading-snug"
              style={{
                background: isLight ? '#fff' : 'rgba(0,0,0,0.25)',
                borderLeft: `3px solid ${COR_GRAVIDADE[p.gravidade] || '#888'}`,
              }}
            >
              <div className="flex items-center gap-1.5 mb-1">
                <AlertTriangle
                  size={11}
                  color={COR_GRAVIDADE[p.gravidade] || '#888'}
                />
                <span
                  className="font-semibold uppercase tracking-wide"
                  style={{ color: COR_GRAVIDADE[p.gravidade] || '#888' }}
                >
                  {labelGravidade(p.gravidade)}
                </span>
                {p.categoria ? (
                  <span style={{ color: '#888' }}>· {p.categoria}</span>
                ) : null}
              </div>
              <p style={{ color: isLight ? '#444' : '#ccc' }}>{p.problema}</p>
              {p.trecho ? (
                <p
                  className="mt-1 italic line-clamp-2"
                  style={{ color: '#888' }}
                  title={p.trecho}
                >
                  “{p.trecho}”
                </p>
              ) : null}
              <p className="mt-1" style={{ color: isLight ? '#166534' : '#86efac' }}>
                Sugestão: {p.sugestao}
              </p>
            </li>
          ))}
        </ul>
      ) : null}

      {!emAndamento ? (
        <p
          className="text-[10px] mt-2 leading-snug"
          style={{ color: isLight ? '#888' : '#777' }}
        >
          {AVISO_RESPONSABILIDADE_IA}
        </p>
      ) : null}
    </div>
  )
}
