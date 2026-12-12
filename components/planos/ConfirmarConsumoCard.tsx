'use client'

/**
 * Cartão de confirmação antes de ações que consomem cota (F1-05).
 * Petições: sempre pergunta.
 * Mensagens: pode marcar "não perguntar de novo nesta sessão".
 */

import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Zap, X } from 'lucide-react'
import { TIPO_COTA_LABEL, type TipoCota } from '@/lib/planos/limites'

/** Alinhado a SESSION_SKIP_CONFIRMAR_MSG em lib/planos/cota.ts */
const SESSION_SKIP_MSG = 'marple_skip_confirmar_mensagem'

export type ConfirmarConsumoPayload = {
  tipo: TipoCota
  quantidade?: number
  usado: number
  limite: number
  mensagem?: string
}

type Props = {
  open: boolean
  payload: ConfirmarConsumoPayload | null
  onConfirm: () => void
  onCancel: () => void
}

function podePularNaSessao(tipo: TipoCota): boolean {
  return tipo === 'mensagem'
}

function skipAtivo(tipo: TipoCota): boolean {
  if (typeof window === 'undefined') return false
  if (!podePularNaSessao(tipo)) return false
  return sessionStorage.getItem(SESSION_SKIP_MSG) === '1'
}

function textoPadrao(opts: ConfirmarConsumoPayload): string {
  const qtd = Math.max(1, opts.quantidade ?? 1)
  const label =
    opts.tipo === 'peticao'
      ? qtd === 1
        ? 'petição'
        : 'petições'
      : opts.tipo === 'mensagem'
        ? qtd === 1
          ? 'mensagem'
          : 'mensagens'
        : TIPO_COTA_LABEL[opts.tipo].toLowerCase()
  return `Isso usa ${qtd} de ${opts.limite} ${label} deste mês. Continuar?`
}

export function ConfirmarConsumoCard({
  open,
  payload,
  onConfirm,
  onCancel,
}: Props) {
  const [naoPerguntar, setNaoPerguntar] = useState(false)

  useEffect(() => {
    if (!open) setNaoPerguntar(false)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onCancel])

  if (!payload) return null

  const texto = payload.mensagem || textoPadrao(payload)
  const podeSkip = podePularNaSessao(payload.tipo)

  function confirmar() {
    if (podeSkip && naoPerguntar) {
      sessionStorage.setItem(SESSION_SKIP_MSG, '1')
    }
    onConfirm()
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[130] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(6px)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onCancel}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirmar-consumo-titulo"
            className="w-full max-w-md rounded-2xl p-5"
            style={{
              background: '#141414',
              border: '1px solid rgba(217,162,27,0.35)',
            }}
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <Zap size={18} style={{ color: '#D9A21B' }} />
                <h2
                  id="confirmar-consumo-titulo"
                  className="text-sm font-bold text-white"
                >
                  Confirmar uso
                </h2>
              </div>
              <button
                type="button"
                onClick={onCancel}
                className="p-1 rounded-lg"
                style={{ color: '#888' }}
                aria-label="Cancelar"
              >
                <X size={16} />
              </button>
            </div>

            <p className="text-sm mb-1" style={{ color: '#CCC' }}>
              {texto}
            </p>
            <p className="text-xs mb-4" style={{ color: '#888' }}>
              {TIPO_COTA_LABEL[payload.tipo]}: {payload.usado}/{payload.limite}
            </p>

            {podeSkip && (
              <label
                className="flex items-center gap-2 mb-4 text-xs cursor-pointer"
                style={{ color: '#A3A3A3' }}
              >
                <input
                  type="checkbox"
                  checked={naoPerguntar}
                  onChange={(e) => setNaoPerguntar(e.target.checked)}
                  className="rounded"
                />
                Não perguntar de novo nesta sessão
              </label>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 py-2.5 rounded-xl text-xs font-semibold"
                style={{
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  color: '#EEE',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmar}
                className="flex-1 py-2.5 rounded-xl text-xs font-bold"
                style={{ background: '#D9A21B', color: '#18213A' }}
              >
                Confirmar
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/**
 * Hook: pede confirmação antes de consumir.
 * Resolve true se o usuário confirmar (ou se skip de mensagem estiver ativo).
 */
export function useConfirmarConsumo() {
  const [open, setOpen] = useState(false)
  const [payload, setPayload] = useState<ConfirmarConsumoPayload | null>(null)
  const [resolver, setResolver] = useState<((ok: boolean) => void) | null>(
    null,
  )

  const pedir = useCallback((p: ConfirmarConsumoPayload): Promise<boolean> => {
    if (skipAtivo(p.tipo)) return Promise.resolve(true)
    return new Promise<boolean>((resolve) => {
      setPayload(p)
      setOpen(true)
      setResolver(() => resolve)
    })
  }, [])

  const onConfirm = useCallback(() => {
    setOpen(false)
    resolver?.(true)
    setResolver(null)
  }, [resolver])

  const onCancel = useCallback(() => {
    setOpen(false)
    resolver?.(false)
    setResolver(null)
  }, [resolver])

  const card = (
    <ConfirmarConsumoCard
      open={open}
      payload={payload}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )

  return { pedir, card, open }
}
