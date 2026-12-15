'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { FileClock } from 'lucide-react'
import { encontrarAgenteNoCatalogo } from '@/lib/agentes/catalogo'
import type { RascunhoPecaResumo } from '@/lib/rascunhos-peca/tipos'

function rotuloPeca(tipo: string): string {
  return encontrarAgenteNoCatalogo(tipo)?.agente.nome || tipo.replace(/-/g, ' ')
}

function formatarSalvoEm(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

export function ContinuarDeRascunhoBloco({ isLight = false }: { isLight?: boolean }) {
  const [total, setTotal] = useState(0)
  const [ultimos, setUltimos] = useState<RascunhoPecaResumo[]>([])
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    let cancel = false
    ;(async () => {
      try {
        const res = await fetch('/api/rascunhos-peca?limite=3', { credentials: 'include' })
        if (!res.ok) {
          setCarregando(false)
          return
        }
        const json = (await res.json()) as {
          rascunhos?: RascunhoPecaResumo[]
          total?: number
        }
        if (cancel) return
        setUltimos(json.rascunhos || [])
        setTotal(json.total ?? (json.rascunhos?.length || 0))
      } catch {
        /* ignore */
      } finally {
        if (!cancel) setCarregando(false)
      }
    })()
    return () => {
      cancel = true
    }
  }, [])

  if (carregando || total === 0) return null

  const border = isLight ? '#E5E7EB' : 'rgba(255,255,255,0.1)'
  const muted = isLight ? '#6B7280' : '#9CA3AF'

  return (
    <section
      className="rounded-xl border p-4 mb-5"
      style={{ borderColor: border, background: isLight ? '#FFFBF2' : 'rgba(212,175,55,0.06)' }}
      aria-label="Continuar de um rascunho"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="text-sm font-semibold flex items-center gap-2" style={{ color: isLight ? '#18213A' : '#F5F5F5' }}>
          <FileClock size={16} aria-hidden />
          Continuar de um rascunho ({total})
        </h2>
        <Link
          href="/rascunhos"
          className="text-xs font-medium hover:underline"
          style={{ color: '#D4AF37' }}
        >
          Ver todos
        </Link>
      </div>
      <ul className="flex flex-col gap-2">
        {ultimos.map((r) => (
          <li key={r.id}>
            <Link
              href={`/gerar-peca?tab=fluxos&peca_rascunho=${r.id}`}
              className="block rounded-lg px-3 py-2 text-sm transition-colors hover:opacity-90"
              style={{
                background: isLight ? '#FFFFFF' : 'rgba(0,0,0,0.25)',
                border: `1px solid ${border}`,
              }}
            >
              <span className="font-medium" style={{ color: isLight ? '#18213A' : '#FAFAFA' }}>
                {r.titulo || rotuloPeca(r.tipo_peca)}
              </span>
              <span className="block text-xs mt-0.5" style={{ color: muted }}>
                {r.cliente_nome || 'Sem cliente'} · {formatarSalvoEm(r.updated_at)}
                {r.campos_faltando > 0
                  ? ` · faltam ${r.campos_faltando} campos obrigatórios`
                  : ' · pronto para gerar'}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}