'use client'

import { modKeyLabel, shortcutNovaConversaIa, shortcutNovaConversaIaAlt, shortcutSidebarToggle } from '@/lib/dashboard-keyboard'

type Props = {
  open: boolean
  isLight: boolean
  onClose: () => void
}

const ROWS = [
  { keys: shortcutSidebarToggle(), desc: 'Recolher ou expandir o menu lateral' },
  { keys: shortcutNovaConversaIa(), desc: 'Nova conversa na Marple IA' },
  { keys: shortcutNovaConversaIaAlt(), desc: 'Nova conversa na Marple IA (alternativo)' },
  { keys: '?', desc: 'Mostrar esta lista de atalhos' },
  { keys: 'Esc', desc: 'Fechar modais e painéis abertos' },
]

export function AtalhosTecladoModal({ open, isLight, onClose }: Props) {
  if (!open) return null

  const textMain = isLight ? '#1E1E1E' : '#fff'
  const textMuted = isLight ? '#666' : '#9ca3af'
  const bg = isLight ? '#FFFFFF' : '#0A0A0A'
  const border = isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.25)'

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="atalhos-teclado-titulo"
    >
      <div
        className="w-full max-w-md rounded-2xl p-6 shadow-2xl"
        style={{ background: bg, border, boxShadow: isLight ? '0 16px 48px rgba(0,0,0,0.12)' : '0 20px 60px rgba(0,0,0,0.7)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2 id="atalhos-teclado-titulo" className="text-lg font-bold" style={{ color: textMain }}>
              Atalhos de teclado
            </h2>
            <p className="text-xs mt-1" style={{ color: textMuted }}>
              No Mac, use {modKeyLabel()} no lugar de Ctrl.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-lg leading-none"
            style={{ color: textMuted, background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)' }}
            aria-label="Fechar"
          >
            ×
          </button>
        </div>
        <ul className="space-y-3">
          {ROWS.map((row) => (
            <li key={row.keys} className="flex items-center justify-between gap-4">
              <span className="text-sm" style={{ color: textMain }}>
                {row.desc}
              </span>
              <kbd
                className="text-xs font-semibold px-2 py-1 rounded-md flex-shrink-0"
                style={{
                  color: isLight ? '#1E1E1E' : '#D4AF37',
                  background: isLight ? '#FFF4D6' : 'rgba(212,175,55,0.12)',
                  border: isLight ? '1px solid #F0D890' : '1px solid rgba(212,175,55,0.25)',
                }}
              >
                {row.keys}
              </kbd>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}