'use client'

import { useEffect } from 'react'
import { X } from 'lucide-react'
import {
  atalhosDestaque,
  atalhosPorGrupo,
  type ChatAtalho,
} from '@/lib/chat-atalhos'
import { ChatAtalhoIconeView } from '@/components/ia/ChatAtalhoIcone'
import { useEscapeKey } from '@/lib/use-escape-key'

type Props = {
  isLight: boolean
  disabled?: boolean
  verMaisAberto: boolean
  onVerMais: (open: boolean) => void
  onEscolher: (atalho: ChatAtalho) => void
}

function Chip({
  atalho,
  isLight,
  disabled,
  onEscolher,
}: {
  atalho: ChatAtalho
  isLight: boolean
  disabled?: boolean
  onEscolher: (a: ChatAtalho) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onEscolher(atalho)}
      disabled={disabled}
      className="flex items-center gap-2 text-xs h-10 px-3 rounded-xl text-left transition-colors disabled:opacity-50 min-w-0"
      style={{
        background: isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)',
        border: isLight ? '1px solid rgba(0,0,0,0.08)' : '1px solid rgba(255,255,255,0.1)',
        color: isLight ? '#374151' : '#c8c4ba',
      }}
    >
      <ChatAtalhoIconeView id={atalho.icone} size={14} className="flex-shrink-0" />
      <span className="truncate">{atalho.rotulo}</span>
    </button>
  )
}

export function ChatAtalhosPainel({
  isLight,
  disabled,
  verMaisAberto,
  onVerMais,
  onEscolher,
}: Props) {
  const destaque = atalhosDestaque()
  const grupos = atalhosPorGrupo()

  useEscapeKey(verMaisAberto, () => onVerMais(false))

  useEffect(() => {
    if (!verMaisAberto) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [verMaisAberto])

  return (
    <>
      <div className="w-full max-w-xl mx-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {destaque.map((a) => (
            <Chip
              key={a.id}
              atalho={a}
              isLight={isLight}
              disabled={disabled}
              onEscolher={onEscolher}
            />
          ))}
        </div>
        <div className="flex justify-center mt-3">
          <button
            type="button"
            onClick={() => onVerMais(true)}
            className="text-[12px] font-medium px-3 py-1.5 rounded-lg transition-colors"
            style={{ color: '#D4AF37' }}
          >
            Ver mais
          </button>
        </div>
      </div>

      {verMaisAberto && (
        <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <button
            type="button"
            className="absolute inset-0"
            aria-label="Fechar atalhos"
            style={{ background: 'rgba(0,0,0,0.45)' }}
            onClick={() => onVerMais(false)}
          />
          <div
            role="dialog"
            aria-modal
            aria-label="Todos os atalhos"
            className="relative w-full sm:max-w-lg max-h-[85dvh] overflow-hidden rounded-t-2xl sm:rounded-2xl flex flex-col"
            style={{
              background: isLight ? '#FFFFFF' : '#16181D',
              border: `1px solid ${isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.1)'}`,
              boxShadow: '0 20px 50px rgba(0,0,0,0.35)',
            }}
          >
            <div
              className="flex items-center justify-between px-4 py-3 flex-shrink-0"
              style={{
                borderBottom: `1px solid ${isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)'}`,
              }}
            >
              <h3
                className="text-sm font-semibold"
                style={{ color: isLight ? '#18213A' : '#F5F0E6' }}
              >
                Atalhos
              </h3>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => onVerMais(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ color: isLight ? '#666' : '#999' }}
              >
                <X size={16} />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 min-h-0 px-4 py-3 space-y-4">
              {grupos.map((g) => (
                <div key={g.grupo}>
                  <div
                    className="text-[10px] font-bold tracking-widest mb-2"
                    style={{ color: isLight ? '#888' : '#666' }}
                  >
                    {g.rotulo.toUpperCase()}
                  </div>
                  <div className="space-y-1">
                    {g.itens.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          onVerMais(false)
                          onEscolher(a)
                        }}
                        className="w-full flex items-start gap-3 px-2.5 py-2.5 rounded-xl text-left transition-colors disabled:opacity-50"
                        style={{
                          color: isLight ? '#18213A' : '#F5F0E6',
                        }}
                      >
                        <span
                          className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
                          style={{
                            background: isLight
                              ? 'rgba(212,175,55,0.1)'
                              : 'rgba(212,175,55,0.12)',
                          }}
                        >
                          <ChatAtalhoIconeView id={a.icone} size={15} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[13px] font-medium">{a.rotulo}</span>
                          <span
                            className="block text-[11px] mt-0.5"
                            style={{ color: isLight ? '#6B6457' : '#9CA3AF' }}
                          >
                            {a.descricao}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
