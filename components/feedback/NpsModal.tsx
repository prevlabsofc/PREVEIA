'use client'

import { useState } from 'react'
import { Loader2, X } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import type { NpsGatilho } from '@/components/feedback/tipos'

type Props = {
  open: boolean
  gatilho: NpsGatilho
  onClose: () => void
  onEnviado: () => void
  isLight?: boolean
}

export function NpsModal({
  open,
  gatilho,
  onClose,
  onEnviado,
  isLight = false,
}: Props) {
  const reduce = useReducedMotion()
  const [nota, setNota] = useState<number | null>(null)
  const [comentario, setComentario] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [msg, setMsg] = useState('')

  const bg = isLight ? '#FFFFFF' : '#0A0A0A'
  const text = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#6B7280' : '#888'

  async function dispensar() {
    try {
      await fetch('/api/feedback/nps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dispensar: true, gatilho }),
      })
    } catch {
      /* silencioso */
    }
    onClose()
  }

  async function enviar() {
    if (nota == null || enviando) return
    setEnviando(true)
    setMsg('')
    try {
      const res = await fetch('/api/feedback/nps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nota,
          comentario: comentario.trim() || null,
          gatilho,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        setMsg(data.error || 'Não foi possível enviar.')
        return
      }
      onEnviado()
      onClose()
    } catch {
      setMsg('Falha de rede. Tente novamente.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            aria-label="Fechar"
            className="fixed inset-0 z-[90]"
            style={{ background: 'rgba(0,0,0,0.45)' }}
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => void dispensar()}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Nota de satisfação"
            className="fixed z-[91] left-1/2 top-1/2 w-[min(26rem,calc(100vw-1.5rem))] rounded-2xl p-5"
            style={{
              background: bg,
              border: isLight
                ? '1px solid #EDEDED'
                : '1px solid rgba(212,175,55,0.25)',
              transform: 'translate(-50%, -50%)',
            }}
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: 8 }}
          >
            <div className="flex items-start justify-between mb-3">
              <h2 className="text-sm font-bold pr-4" style={{ color: text }}>
                De 0 a 10, quanto você recomendaria o Marple?
              </h2>
              <button
                type="button"
                onClick={() => void dispensar()}
                className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
                style={{ color: muted }}
                aria-label="Fechar"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {Array.from({ length: 11 }, (_, i) => i).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setNota(n)}
                  className="w-8 h-8 rounded-lg text-xs font-bold transition-colors"
                  style={{
                    background:
                      nota === n
                        ? '#D4AF37'
                        : isLight
                          ? '#F3F3F3'
                          : 'rgba(255,255,255,0.06)',
                    color: nota === n ? '#000' : muted,
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
            <textarea
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              placeholder="Comentário opcional"
              rows={3}
              className="w-full rounded-xl px-3 py-2 text-sm outline-none resize-none mb-3"
              style={{
                background: isLight ? '#F5F5F5' : '#141410',
                border: isLight ? '1px solid #E5E5E5' : '1px solid #2A2A2A',
                color: text,
              }}
              spellCheck
            />
            {msg && (
              <p className="text-xs mb-2" style={{ color: '#EF4444' }}>
                {msg}
              </p>
            )}
            <button
              type="button"
              onClick={() => void enviar()}
              disabled={nota == null || enviando}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold disabled:opacity-50"
              style={{ background: '#D4AF37', color: '#000' }}
            >
              {enviando ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Enviando…
                </>
              ) : (
                'Enviar'
              )}
            </button>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
