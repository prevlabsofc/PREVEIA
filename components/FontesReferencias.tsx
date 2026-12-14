'use client'

import { useState } from 'react'
import { ChevronDown, ExternalLink, Search } from 'lucide-react'
import type { FonteJuridica } from '@/lib/fontes-juridicas'

interface FontesReferenciasProps {
  fontes: FonteJuridica[]
  isLight?: boolean
  /** Versão reduzida, para uso dentro de bolhas de chat. */
  compact?: boolean
  className?: string
}

function SeloFonte({
  fonte,
}: {
  fonte: FonteJuridica
}) {
  if (fonte.naoVerificada) {
    return (
      <span
        className="text-[10px] tracking-wide flex-shrink-0 mt-[2px]"
        style={{ color: 'var(--text-muted)' }}
        title="Citação sem fonte oficial resolvida"
      >
        não verificada
      </span>
    )
  }
  if (fonte.busca) {
    return (
      <span
        className="text-[10px] tracking-wide flex-shrink-0 mt-[2px]"
        style={{ color: 'var(--text-muted)' }}
        title="Link para busca oficial — confira o inteiro teor"
      >
        PLAUSÍVEL
      </span>
    )
  }
  return (
    <span
      className="text-[10px] tracking-wide flex-shrink-0 mt-[2px]"
      style={{ color: 'var(--text-muted)' }}
    >
      {fonte.orgao}
    </span>
  )
}

export function FontesReferencias({
  fontes,
  isLight = false,
  compact = false,
  className = '',
}: FontesReferenciasProps) {
  const [aberto, setAberto] = useState(false)

  if (!fontes || fontes.length === 0) return null

  const border = isLight ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.1)'
  const titleColor = 'var(--text-muted)'
  const labelColor = isLight ? '#1E1E1E' : '#e5e5e5'
  const descColor = isLight ? '#5E5E5E' : 'var(--text-muted)'

  return (
    <div
      className={`rounded-xl overflow-hidden ${compact ? 'mt-3' : 'mt-4'} ${className}`}
      style={{
        background: 'transparent',
        border: `1px solid ${border}`,
      }}
    >
      <button
        type="button"
        aria-expanded={aberto}
        onClick={() => setAberto((v) => !v)}
        className="w-full flex items-center gap-2 px-3 py-2 text-left"
        style={{ color: titleColor }}
      >
        <span className="text-[12px] font-medium" style={{ color: titleColor }}>
          Fontes ({fontes.length})
        </span>
        <ChevronDown
          size={14}
          className="ml-auto flex-shrink-0 transition-transform"
          style={{
            color: titleColor,
            transform: aberto ? 'rotate(180deg)' : undefined,
          }}
          aria-hidden
        />
      </button>

      {aberto ? (
        <>
          <ul
            className="px-2 pb-2 space-y-1"
            style={{ borderTop: `1px solid ${border}` }}
          >
            {fontes.map((fonte) => {
              const semLink = Boolean(fonte.naoVerificada) || !fonte.url
              const inner = (
                <>
                  {semLink ? null : fonte.busca ? (
                    <Search
                      size={11}
                      className="flex-shrink-0 mt-[3px] opacity-60"
                      style={{ color: 'var(--text-muted)' }}
                    />
                  ) : (
                    <ExternalLink
                      size={11}
                      className="flex-shrink-0 mt-[3px] opacity-60"
                      style={{ color: 'var(--text-muted)' }}
                    />
                  )}
                  <span className="flex-1 min-w-0">
                    <span
                      className={`text-xs font-medium ${semLink ? '' : 'underline decoration-transparent group-hover:decoration-[rgba(128,128,128,0.5)] underline-offset-2'} transition-colors`}
                      style={{ color: labelColor }}
                    >
                      {fonte.label}
                    </span>
                    {fonte.descricao ? (
                      <span
                        className="block text-[11px] leading-snug mt-0.5"
                        style={{ color: descColor }}
                      >
                        {fonte.descricao}
                      </span>
                    ) : null}
                  </span>
                  <SeloFonte fonte={fonte} />
                </>
              )

              return (
                <li key={fonte.id}>
                  {semLink ? (
                    <div className="flex items-start gap-2 px-2 py-1.5 rounded-lg">
                      {inner}
                    </div>
                  ) : (
                    <a
                      href={fonte.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-start gap-2 px-2 py-1.5 rounded-lg transition-colors duration-200 hover:bg-[rgba(128,128,128,0.08)]"
                    >
                      {inner}
                    </a>
                  )}
                </li>
              )
            })}
          </ul>

          <p
            className="px-3 pb-2.5 leading-snug"
            style={{
              fontSize: 11,
              color: 'var(--text-muted)',
            }}
          >
            Links para portais oficiais. Itens com lupa abrem a busca oficial do órgão — confira
            sempre o inteiro teor antes de citar.
          </p>
        </>
      ) : null}
    </div>
  )
}
