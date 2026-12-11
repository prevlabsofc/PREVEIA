'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, X, Zap } from 'lucide-react'
import {
  TIPO_COTA_LABEL,
  type EscopoCota,
  type TipoCota,
} from '@/lib/planos/limites'

export type LimiteModalPayload = {
  codigo: string
  tipo: TipoCota
  message: string
  usado?: number
  limite?: number
  label?: string
  podeComprarPacote?: boolean
  escopoCota?: EscopoCota
}

type Props = {
  open: boolean
  payload: LimiteModalPayload | null
  onClose: () => void
  onComprarPacote?: (pacoteId: 'mensagens_500' | 'peticoes_20') => void
  comprando?: boolean
}

export function LimiteCotaModal({
  open,
  payload,
  onClose,
  onComprarPacote,
  comprando,
}: Props) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!payload) return null

  const label = payload.label || TIPO_COTA_LABEL[payload.tipo] || 'Cota'
  const trialAcabou = payload.codigo === 'trial_expirado'
  const esgotou = payload.codigo === 'cota_esgotada' || trialAcabou
  const podePacote =
    Boolean(payload.podeComprarPacote) &&
    !trialAcabou &&
    (payload.tipo === 'mensagem' || payload.tipo === 'peticao')

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(6px)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="limite-cota-titulo"
            className="w-full max-w-md rounded-2xl p-5"
            style={{
              background: '#141414',
              border: '1px solid rgba(212,175,55,0.35)',
            }}
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle size={18} style={{ color: '#F59E0B' }} />
                <h2
                  id="limite-cota-titulo"
                  className="text-sm font-bold text-white"
                >
                  {trialAcabou ? 'Teste encerrado' : `${label} esgotadas`}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded-lg"
                style={{ color: '#888' }}
                aria-label="Fechar"
              >
                <X size={16} />
              </button>
            </div>

            <p className="text-sm mb-2" style={{ color: '#CCC' }}>
              {payload.message}
            </p>

            {typeof payload.usado === 'number' &&
              typeof payload.limite === 'number' && (
                <p className="text-xs mb-4" style={{ color: '#888' }}>
                  {payload.escopoCota === 'office' ? 'Escritório' : 'Você'}:{' '}
                  {payload.usado}/{payload.limite}{' '}
                  {(payload.label || label).toLowerCase()}
                </p>
              )}

            {trialAcabou && (
              <p className="text-xs mb-4" style={{ color: '#A3A3A3' }}>
                Seus dados e documentos permanecem salvos. A IA fica bloqueada até
                você assinar um plano.
              </p>
            )}

            <div className="flex flex-col gap-2">
              <Link
                href="/assinatura"
                className="btn-gold flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold"
                onClick={onClose}
              >
                <Zap size={13} /> Fazer upgrade
              </Link>

              {podePacote && payload.tipo === 'mensagem' && (
                <button
                  type="button"
                  disabled={comprando}
                  onClick={() => onComprarPacote?.('mensagens_500')}
                  className="py-2.5 rounded-xl text-xs font-semibold"
                  style={{
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    color: '#EEE',
                  }}
                >
                  {comprando
                    ? 'Gerando cobrança…'
                    : 'Comprar +500 mensagens (R$ 29)'}
                </button>
              )}

              {podePacote && payload.tipo === 'peticao' && (
                <button
                  type="button"
                  disabled={comprando}
                  onClick={() => onComprarPacote?.('peticoes_20')}
                  className="py-2.5 rounded-xl text-xs font-semibold"
                  style={{
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    color: '#EEE',
                  }}
                >
                  {comprando
                    ? 'Gerando cobrança…'
                    : 'Comprar +20 petições (R$ 39)'}
                </button>
              )}

              {!esgotou && (
                <button
                  type="button"
                  onClick={onClose}
                  className="text-xs py-2"
                  style={{ color: '#777' }}
                >
                  Fechar
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Hook simples para abrir o modal a partir de erros de API. */
export function useLimiteCotaModal() {
  const [open, setOpen] = useState(false)
  const [payload, setPayload] = useState<LimiteModalPayload | null>(null)
  const [comprando, setComprando] = useState(false)
  const [pix, setPix] = useState<{
    qrCode: string
    billingId: string
    label: string
  } | null>(null)

  function abrirDeErro(
    err: Partial<LimiteModalPayload> & { message?: string; error?: string },
  ) {
    const codigo = String(err.codigo || err.error || 'cota_esgotada')
    if (
      ![
        'cota_esgotada',
        'trial_expirado',
        'email_nao_confirmado',
        'email_descartavel',
        'trial_ip_limite',
      ].includes(codigo) &&
      codigo !== 'trial_expired'
    ) {
      return false
    }
    setPayload({
      codigo: codigo === 'trial_expired' ? 'trial_expirado' : codigo,
      tipo: (err.tipo as TipoCota) || 'peticao',
      message: err.message || 'Limite de uso atingido.',
      usado: err.usado,
      limite: err.limite,
      label: err.label,
      podeComprarPacote: err.podeComprarPacote,
      escopoCota: err.escopoCota,
    })
    setOpen(true)
    return true
  }

  async function comprarPacote(pacoteId: 'mensagens_500' | 'peticoes_20') {
    setComprando(true)
    try {
      const res = await fetch('/api/consumo/comprar-pacote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pacoteId }),
      })
      const data = await res.json()
      if (!res.ok) {
        setPayload((p) =>
          p
            ? {
                ...p,
                message: data.message || data.error || 'Não foi possível gerar a cobrança.',
              }
            : p,
        )
        return
      }
      setPix({
        qrCode: data.qrCode || '',
        billingId: data.billingId || '',
        label: data.pacote?.label || pacoteId,
      })
      if (data.billingId) {
        const t = window.setInterval(async () => {
          const c = await fetch(`/api/checar-pagamento?id=${data.billingId}`)
          const j = await c.json()
          if (j.paid) {
            window.clearInterval(t)
            setPix(null)
            setOpen(false)
            window.location.reload()
          }
        }, 3000)
      }
    } finally {
      setComprando(false)
    }
  }

  return {
    open,
    payload,
    comprando,
    pix,
    setOpen,
    abrirDeErro,
    comprarPacote,
    fechar: () => {
      setOpen(false)
      setPix(null)
    },
  }
}
