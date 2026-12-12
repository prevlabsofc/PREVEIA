'use client'

import { useEffect, useState } from 'react'
import { Loader2, X, Bug } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  instalarCapturaConsoleErros,
  obterUltimosErrosConsole,
} from '@/components/feedback/console-erros'
import { capturarTelaMascarada } from '@/components/feedback/capturar-tela'

type Props = {
  open: boolean
  onClose: () => void
  isLight?: boolean
  officeId?: string | null
}

export function ReportarProblemaModal({
  open,
  onClose,
  isLight = false,
  officeId = null,
}: Props) {
  const reduce = useReducedMotion()
  const [descricao, setDescricao] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [msg, setMsg] = useState('')
  const [ok, setOk] = useState(false)

  useEffect(() => {
    instalarCapturaConsoleErros()
  }, [])

  useEffect(() => {
    if (!open) {
      setDescricao('')
      setMsg('')
      setOk(false)
      setEnviando(false)
    }
  }, [open])

  async function enviar() {
    if (!descricao.trim() || enviando) return
    setEnviando(true)
    setMsg('')
    try {
      const screenshot = await capturarTelaMascarada()
      const res = await fetch('/api/feedback/problema', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          descricao: descricao.trim(),
          pagina_atual:
            typeof window !== 'undefined' ? window.location.href : null,
          navegador:
            typeof navigator !== 'undefined' ? navigator.userAgent : null,
          screenshot_data: screenshot,
          console_erros: obterUltimosErrosConsole(),
          office_id: officeId,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        error?: string
        ok?: boolean
      }
      if (!res.ok) {
        setMsg(data.error || 'Não foi possível enviar o relato.')
        return
      }
      setOk(true)
      setMsg('Obrigado! Recebemos seu relato.')
      setTimeout(() => onClose(), 1200)
    } catch {
      setMsg('Falha de rede ao enviar. Tente novamente.')
    } finally {
      setEnviando(false)
    }
  }

  const bg = isLight ? '#FFFFFF' : '#0A0A0A'
  const text = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#6B7280' : '#888'

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            aria-label="Fechar"
            className="fixed inset-0 z-[90]"
            style={{ background: 'rgba(0,0,0,0.55)' }}
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            data-marple-feedback-modal="1"
            role="dialog"
            aria-modal="true"
            aria-label="Reportar problema"
            className="fixed z-[91] left-1/2 top-1/2 w-[min(28rem,calc(100vw-1.5rem))] rounded-2xl p-5"
            style={{
              background: bg,
              border: isLight
                ? '1px solid #EDEDED'
                : '1px solid rgba(212,175,55,0.25)',
              transform: 'translate(-50%, -50%)',
              boxShadow: '0 20px 60px rgba(0,0,0,0.45)',
            }}
            initial={reduce ? false : { opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0, y: 8, scale: 0.98 }}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Bug size={16} color="#D4AF37" />
                <h2 className="text-sm font-bold" style={{ color: text }}>
                  Reportar problema
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full flex items-center justify-center"
                style={{ color: muted }}
                aria-label="Fechar"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs mb-3 leading-relaxed" style={{ color: muted }}>
              Descreva o que aconteceu. Enviaremos automaticamente um print da
              tela (campos de texto mascarados), a página atual, o navegador e
              os últimos erros do console.
            </p>
            <textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="O que deu errado?"
              rows={5}
              className="w-full rounded-xl px-3 py-2.5 text-sm outline-none resize-none mb-3"
              style={{
                background: isLight ? '#F5F5F5' : '#141410',
                border: isLight ? '1px solid #E5E5E5' : '1px solid #2A2A2A',
                color: text,
              }}
              spellCheck
            />
            {msg && (
              <p
                className="text-xs mb-2"
                style={{ color: ok ? '#22C55E' : '#EF4444' }}
              >
                {msg}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void enviar()}
                disabled={enviando || !descricao.trim() || ok}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold disabled:opacity-50"
                style={{ background: '#D4AF37', color: '#000' }}
              >
                {enviando ? (
                  <>
                    <Loader2 size={14} className="animate-spin" /> Enviando…
                  </>
                ) : (
                  'Enviar relato'
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-sm"
                style={{
                  border: isLight
                    ? '1px solid #E5E5E5'
                    : '1px solid rgba(255,255,255,0.1)',
                  color: muted,
                }}
              >
                Cancelar
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
