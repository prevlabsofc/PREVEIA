'use client'

import type { SobreCardDados } from '@/lib/sobre-escritorio/types'

type Props = {
  dados: SobreCardDados
  isLight?: boolean
  /** Variante embutida (preview em Configurações) — sem chrome de modal */
  embedded?: boolean
  onAbrirMarple?: () => void
  onClose?: () => void
  className?: string
}

/**
 * Card visual "Sobre o escritório" / autônomo.
 * Texto puro via React (escapado) — nunca dangerouslySetInnerHTML.
 */
export function SobreEscritorioCard({
  dados,
  isLight,
  embedded,
  onAbrirMarple,
  onClose,
  className,
}: Props) {
  const inicial = (dados.nome.trim().charAt(0) || 'E').toUpperCase()
  const body = (
    <>
      <div className={`flex items-center justify-between ${embedded ? 'mb-4' : 'mb-6'}`}>
        <div className="flex items-center gap-3 min-w-0">
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              overflow: 'hidden',
              background: isLight ? '#F5F5F0' : '#1A1A14',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              color: '#D4AF37',
              fontWeight: 800,
              fontSize: 16,
            }}
          >
            {dados.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={dados.logoUrl}
                alt=""
                style={{ width: '90%', height: '90%', objectFit: 'contain' }}
              />
            ) : (
              inicial
            )}
          </div>
          <div className="min-w-0">
            <div
              className="text-xl font-black truncate"
              style={{ color: isLight ? '#1E1E1E' : '#ffffff' }}
              title={dados.nome}
            >
              {dados.nome}
            </div>
            {dados.slogan ? (
              <div
                className="text-xs mt-0.5 truncate"
                style={{ color: isLight ? '#A8770F' : '#F5C518' }}
                title={dados.slogan}
              >
                {dados.slogan}
              </div>
            ) : (
              <div
                className="text-[10px] tracking-[0.2em] mt-0.5"
                style={{ color: isLight ? '#9E9E9E' : '#6b7280' }}
              >
                {dados.fonte === 'lawyer' ? 'ADVOGADO' : 'ESCRITÓRIO'}
              </div>
            )}
          </div>
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            style={{ color: isLight ? '#9E9E9E' : '#6b7280', fontSize: 22, lineHeight: 1 }}
            aria-label="Fechar"
          >
            ×
          </button>
        ) : null}
      </div>

      <div
        className="space-y-5 text-sm leading-relaxed"
        style={{ color: isLight ? '#374151' : '#d1d5db' }}
      >
        {dados.texto ? (
          <div>
            <h3
              className="font-bold mb-2"
              style={{ color: isLight ? '#A8770F' : '#F5C518' }}
            >
              Sobre nós
            </h3>
            <p style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{dados.texto}</p>
          </div>
        ) : (
          <p style={{ color: isLight ? '#9E9E9E' : '#6b7280' }}>
            Ainda não há um texto &quot;Sobre nós&quot;. Edite em Configurações → Escritório.
          </p>
        )}

        {dados.areas.length > 0 ? (
          <div>
            <h3
              className="font-bold mb-2"
              style={{ color: isLight ? '#A8770F' : '#F5C518' }}
            >
              Áreas de atuação
            </h3>
            <div className="flex flex-wrap gap-2">
              {dados.areas.map((a) => (
                <span
                  key={a}
                  className="text-xs px-2.5 py-1 rounded-full"
                  style={{
                    border: '1px solid rgba(212,175,55,0.35)',
                    color: isLight ? '#A8770F' : '#F5C518',
                    background: isLight
                      ? 'rgba(212,175,55,0.08)'
                      : 'rgba(212,175,55,0.1)',
                  }}
                >
                  {a}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        {(dados.telefone || dados.email || dados.endereco) && (
          <div>
            <h3
              className="font-bold mb-2"
              style={{ color: isLight ? '#A8770F' : '#F5C518' }}
            >
              Contato
            </h3>
            {dados.telefone ? (
              <p>
                Telefone:{' '}
                <span style={{ color: '#D4AF37' }}>{dados.telefone}</span>
              </p>
            ) : null}
            {dados.email ? (
              <p>
                E-mail:{' '}
                <span style={{ color: '#D4AF37' }}>{dados.email}</span>
              </p>
            ) : null}
            {dados.endereco ? (
              <p style={{ wordBreak: 'break-word' }}>{dados.endereco}</p>
            ) : null}
          </div>
        )}

        {onAbrirMarple ? (
          <div
            className="pt-2 border-t"
            style={{ borderColor: isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)' }}
          >
            <button
              type="button"
              onClick={onAbrirMarple}
              className="text-xs underline-offset-2 hover:underline"
              style={{ color: isLight ? '#9E9E9E' : '#6b7280' }}
            >
              Sobre o Marple
            </button>
          </div>
        ) : null}
      </div>
    </>
  )

  if (embedded) {
    return (
      <div
        className={className}
        data-testid="sobre-escritorio-card"
        style={{
          background: isLight ? '#FFFFFF' : '#0A0A0A',
          border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.25)',
          borderRadius: 24,
          padding: 24,
          boxShadow: isLight
            ? '0 8px 24px rgba(0,0,0,0.06)'
            : '0 8px 24px rgba(0,0,0,0.35)',
        }}
      >
        {body}
      </div>
    )
  }

  return (
    <div
      className={`w-full max-w-2xl rounded-3xl p-8 overflow-auto max-h-[85vh] ${className || ''}`}
      data-testid="sobre-escritorio-card"
      style={{
        background: isLight ? '#FFFFFF' : '#0A0A0A',
        border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.25)',
        boxShadow: isLight
          ? '0 20px 60px rgba(0,0,0,0.12)'
          : '0 20px 60px rgba(0,0,0,0.7)',
      }}
      onClick={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-label={`Sobre ${dados.nome}`}
    >
      {body}
    </div>
  )
}
