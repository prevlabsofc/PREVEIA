'use client'

import { AlertTriangle } from 'lucide-react'

type Props = {
  open: boolean
  kind: 'formatacao' | 'clausula'
  mensagem: string
  isLight?: boolean
  onConfirmar: () => void
  onCancelar: () => void
}

/**
 * Confirmação antes de aplicar op com risco de formatação
 * ou mudança de cláusula jurídica (reusa o espírito do item 6).
 */
export function ConfirmacaoEdicaoModal({
  open,
  kind,
  mensagem,
  isLight = false,
  onConfirmar,
  onCancelar,
}: Props) {
  if (!open) return null

  const titulo =
    kind === 'formatacao'
      ? 'Formatação pode mudar'
      : 'Cláusula / citação jurídica'

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.45)' }}
      role="dialog"
      aria-modal
      aria-labelledby="confirm-edicao-titulo"
    >
      <div
        className="w-full max-w-md rounded-2xl p-5 shadow-xl"
        style={{
          background: isLight ? '#fff' : '#15171e',
          border: isLight
            ? '1px solid rgba(0,0,0,0.08)'
            : '1px solid rgba(255,255,255,0.1)',
        }}
      >
        <div className="flex items-start gap-3 mb-3">
          <AlertTriangle
            className="shrink-0 mt-0.5"
            size={20}
            style={{ color: '#F59E0B' }}
          />
          <div>
            <h2
              id="confirm-edicao-titulo"
              className="text-sm font-bold mb-1"
              style={{ color: isLight ? '#1E1E1E' : '#F5F0E6' }}
            >
              {titulo}
            </h2>
            <p className="text-xs leading-relaxed" style={{ color: '#888' }}>
              {mensagem}
            </p>
            {kind === 'clausula' ? (
              <p
                className="text-[11px] mt-2 leading-snug"
                style={{ color: '#F59E0B' }}
              >
                Após aceitar, revise a citação na base verificada (Manter /
                Remover / Substituir) antes de protocolar.
              </p>
            ) : (
              <p
                className="text-[11px] mt-2 leading-snug"
                style={{ color: '#F59E0B' }}
              >
                Essa parte pode mudar a formatação no .docx final.
              </p>
            )}
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-4">
          <button
            type="button"
            onClick={onCancelar}
            className="px-3 py-2 rounded-lg text-xs font-semibold"
            style={{ color: '#888' }}
          >
            Recusar trecho
          </button>
          <button
            type="button"
            onClick={onConfirmar}
            className="px-3 py-2 rounded-lg text-xs font-bold"
            style={{ background: '#D4AF37', color: '#18213A' }}
          >
            Confirmar e aplicar na prévia
          </button>
        </div>
      </div>
    </div>
  )
}
