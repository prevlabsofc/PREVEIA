/**
 * @deprecated Preferir LimitePlanoModal + LimitePlanoProvider.
 * Mantém o hook legado apontando para o modal unificado via evento global.
 */

'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  LimitePlanoModal,
  type LimitePlanoPayload,
} from '@/components/planos/LimitePlanoModal'
import { emitirLimitePlano } from '@/components/planos/LimitePlanoProvider'
import { normalizarPlanLimitPayload } from '@/lib/planos/plan-limite'
import { urlCheckoutPacote } from '@/lib/planos/pacotes'
import type { TipoCota } from '@/lib/planos/limites'

export type LimiteModalPayload = {
  codigo: string
  tipo: TipoCota
  message: string
  usado?: number
  limite?: number
  label?: string
  podeComprarPacote?: boolean
  escopoCota?: 'office' | 'user'
}

type Props = {
  open: boolean
  payload: LimiteModalPayload | null
  onClose: () => void
  onComprarPacote?: (pacoteId: 'mensagens_500' | 'peticoes_20') => void
  comprando?: boolean
  isLight?: boolean
}

export function LimiteCotaModal({
  open,
  payload,
  onClose,
  isLight = false,
}: Props) {
  const normalized = payload
    ? normalizarPlanLimitPayload({
        ...payload,
        code: 'PLAN_LIMIT_REACHED',
        recurso:
          payload.tipo === 'peticao'
            ? 'peticoes'
            : payload.tipo === 'anexo'
              ? 'anexos'
              : payload.tipo === 'contrato_ia'
                ? 'contratos'
                : 'mensagens',
        plano_atual: 'trial',
        escopo: payload.escopoCota === 'office' ? 'escritorio' : 'usuario',
        pode_alterar_plano: true,
      })
    : null

  return (
    <LimitePlanoModal
      open={open}
      payload={normalized as LimitePlanoPayload | null}
      onClose={onClose}
      isLight={isLight}
    />
  )
}

/** Hook legado — preferir useLimitePlanoModal do provider. */
export function useLimiteCotaModal() {
  const router = useRouter()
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
        'PLAN_LIMIT_REACHED',
      ].includes(codigo) &&
      codigo !== 'trial_expired'
    ) {
      return false
    }
    emitirLimitePlano({
      ...err,
      codigo: codigo === 'trial_expired' ? 'trial_expirado' : codigo,
      tipo: (err.tipo as TipoCota) || 'peticao',
    })
    return true
  }

  async function comprarPacote(pacoteId: 'mensagens_500' | 'peticoes_20') {
    setComprando(true)
    try {
      const href =
        pacoteId === 'mensagens_500'
          ? urlCheckoutPacote({ tipo: 'mensagens', qtd: 500 })
          : urlCheckoutPacote({ tipo: 'peticoes', qtd: 20 })
      setOpen(false)
      router.push(href)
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
