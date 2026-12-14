'use client'

import { type LucideIcon } from 'lucide-react'
import { partesDestaqueBusca } from '@/lib/busca-texto'

export type AgenteCatalogItem = {
  key: string
  nome: string
  desc: string
  tags: string[]
}

type Props = {
  agent: AgenteCatalogItem
  color: string
  Icon: LucideIcon
  isLight?: boolean
  onStart: () => void
  /** Termo de busca para destaque discreto no título */
  destaqueQuery?: string
}

function TituloComDestaque({
  texto,
  query,
  color,
}: {
  texto: string
  query?: string
  color: string
}) {
  if (!query?.trim()) return <>{texto}</>
  const partes = partesDestaqueBusca(texto, query)
  return (
    <>
      {partes.map((p, i) =>
        p.match ? (
          <strong key={i} className="font-bold" style={{ color }}>
            {p.texto}
          </strong>
        ) : (
          <span key={i}>{p.texto}</span>
        ),
      )}
    </>
  )
}

/**
 * Linha compacta do catálogo: nome + descrição truncada + badge + Gerar.
 */
export function AgenteCatalogCard({
  agent,
  color,
  Icon,
  isLight = false,
  onStart,
  destaqueQuery,
}: Props) {
  const titleColor = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#6B7280' : '#888'
  const surface = isLight ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.03)'
  const border = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.07)'

  return (
    <div
      className="flex items-center gap-2.5 min-h-[56px] px-3 py-2 rounded-xl cursor-pointer transition-colors hover:bg-[rgba(212,175,55,0.06)]"
      style={{ background: surface, border: `1px solid ${border}` }}
      onClick={onStart}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onStart()
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`Gerar modelo ${agent.nome}`}
    >
      <div
        className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
        style={{ background: `${color}15` }}
        aria-hidden
      >
        <Icon size={16} color={color} />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <h3
            className="text-sm font-semibold leading-snug line-clamp-2 min-w-0"
            style={{ color: titleColor }}
          >
            <TituloComDestaque
              texto={agent.nome}
              query={destaqueQuery}
              color={titleColor}
            />
          </h3>
          <span
            className="text-[9px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0"
            style={{ background: 'rgba(34,197,94,0.12)', color: '#22C55E' }}
          >
            Pronto
          </span>
        </div>
        <p className="text-[11px] truncate mt-0.5" style={{ color: muted }}>
          {agent.desc}
        </p>
      </div>

      <button
        type="button"
        className="flex-shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-bold"
        style={{
          background: 'var(--form-btn-primary-bg, var(--action-primary, #D4AF37))',
          color: 'var(--form-btn-primary-text, #18213A)',
        }}
        onClick={(e) => {
          e.stopPropagation()
          onStart()
        }}
      >
        Gerar
      </button>
    </div>
  )
}
