'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Zap } from 'lucide-react'
import type { CotaConsumoResumo } from '@/lib/planos/cota'
import { LimiteCotaModal, useLimiteCotaModal } from '@/components/planos/LimiteCotaModal'

type ConsumoApi = CotaConsumoResumo & {
  podeComprarPacote?: boolean
}

type Props = {
  collapsed: boolean
  isLight?: boolean
}

export function ConsumoSidebar({ collapsed, isLight }: Props) {
  const [consumo, setConsumo] = useState<ConsumoApi | null>(null)
  const [consumoIndisponivel, setConsumoIndisponivel] = useState(false)
  const modal = useLimiteCotaModal()

  const carregar = useCallback(async () => {
    try {
      const res = await fetch('/api/consumo')
      if (!res.ok) {
        setConsumoIndisponivel(true)
        return
      }
      const data = (await res.json()) as ConsumoApi
      setConsumo(data)
      setConsumoIndisponivel(false)
    } catch {
      setConsumoIndisponivel(true)
    }
  }, [])

  useEffect(() => {
    void carregar()
    const t = window.setInterval(() => void carregar(), 60_000)
    function onRefresh() {
      void carregar()
    }
    function onLimite(e: Event) {
      const detail = (e as CustomEvent).detail || {}
      modal.abrirDeErro({
        ...detail,
        podeComprarPacote:
          detail.podeComprarPacote ??
          (detail.plan !== 'trial' && detail.plan != null
            ? true
            : undefined),
      })
    }
    window.addEventListener('marple:consumo-refresh', onRefresh)
    window.addEventListener('marple:limite-cota', onLimite)
    return () => {
      window.clearInterval(t)
      window.removeEventListener('marple:consumo-refresh', onRefresh)
      window.removeEventListener('marple:limite-cota', onLimite)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- modal estável via event bus
  }, [carregar])

  useEffect(() => {
    if (!consumo) return
    if (consumo.aviso100.length && !sessionStorage.getItem('marple_aviso100')) {
      sessionStorage.setItem('marple_aviso100', '1')
      modal.abrirDeErro({
        codigo: 'cota_esgotada',
        tipo: consumo.aviso100[0]!,
        message:
          consumo.escopoCota === 'office'
            ? `O escritório atingiu 100% do limite de ${consumo.aviso100[0]}.`
            : `Você atingiu 100% do limite de ${consumo.aviso100[0]}.`,
        podeComprarPacote: consumo.podeComprarPacote,
        escopoCota: consumo.escopoCota,
        usado: consumo.peticoes?.usado,
        limite: consumo.peticoes?.limite,
      })
    } else if (
      consumo.aviso80.length &&
      !sessionStorage.getItem('marple_aviso80')
    ) {
      sessionStorage.setItem('marple_aviso80', '1')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consumo?.aviso100?.join(','), consumo?.aviso80?.join(',')])

  const pet = consumo?.peticoes
  const msg = consumo?.mensagens
  const isUrgent =
    Boolean(consumo?.trialExpirado) ||
    (pet != null && pet.usado >= pet.limite) ||
    (msg != null && msg.usado >= msg.limite)
  const near =
    (pet != null && pet.limite > 0 && pet.usado / pet.limite >= 0.8) ||
    (msg != null && msg.limite > 0 && msg.usado / msg.limite >= 0.8)

  const trialLine =
    consumo?.plan === 'trial' && consumo.trialDiasRestantes != null
      ? consumo.trialExpirado
        ? 'Teste encerrado'
        : `Teste termina em ${consumo.trialDiasRestantes} dia${consumo.trialDiasRestantes === 1 ? '' : 's'}`
      : null

  if (collapsed) {
    return (
      <>
        <Link
          href="/assinatura"
          title="Consumo / upgrade"
          className="mx-auto mb-3 w-9 h-9 rounded-xl flex items-center justify-center"
          style={{
            background: isUrgent
              ? 'rgba(239,68,68,0.2)'
              : 'rgba(212,175,55,0.15)',
            color: isUrgent ? '#F87171' : '#D4AF37',
          }}
        >
          <Zap size={15} />
        </Link>
        <LimiteCotaModal
          open={modal.open}
          payload={modal.payload}
          onClose={modal.fechar}
          onComprarPacote={modal.comprarPacote}
          comprando={modal.comprando}
        />
      </>
    )
  }

  return (
    <>
      <div
        className="mx-3 mb-3 p-3 rounded-2xl"
        style={{
          background: isLight
            ? isUrgent
              ? '#FEE2E2'
              : near
                ? '#FFF4D6'
                : '#FFF4D6'
            : isUrgent
              ? 'rgba(239,68,68,0.08)'
              : 'rgba(212,175,55,0.06)',
          border: `1px solid ${isUrgent ? 'rgba(239,68,68,0.35)' : 'rgba(212,175,55,0.15)'}`,
        }}
      >
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-bold" style={{ color: '#D4AF37' }}>
            CONSUMO
          </span>
          {near && !isUrgent && (
            <span className="text-[8px] font-semibold" style={{ color: '#F59E0B' }}>
              80%+
            </span>
          )}
        </div>

        <div className="text-[10px] mb-1 leading-relaxed" style={{ color: '#999' }}>
          {consumoIndisponivel && !consumo ? (
            'Consumo indisponível'
          ) : (
            <>
              {consumo?.escopoCota === 'office' ? 'Escritório' : 'Você'}:{' '}
              {pet?.usado ?? '—'}/{pet?.limite ?? '—'} petições
              {' · '}
              {msg?.usado ?? '—'}/{msg?.limite ?? '—'} mensagens
              {trialLine ? ` · ${trialLine}` : ''}
            </>
          )}
        </div>

        <div
          className="w-full h-1.5 rounded-full mb-1.5"
          style={{ background: 'rgba(255,255,255,0.06)' }}
        >
          <div
            className="h-full rounded-full"
            style={{
              width: `${pet && pet.limite ? Math.min((pet.usado / pet.limite) * 100, 100) : 0}%`,
              background: isUrgent
                ? 'linear-gradient(90deg, #EF4444, #F87171)'
                : 'linear-gradient(90deg, #D4AF37, #F0D060)',
            }}
          />
        </div>
        <div
          className="w-full h-1 rounded-full mb-3"
          style={{ background: 'rgba(255,255,255,0.04)' }}
          title="Mensagens"
        >
          <div
            className="h-full rounded-full"
            style={{
              width: `${msg && msg.limite ? Math.min((msg.usado / msg.limite) * 100, 100) : 0}%`,
              background: 'rgba(212,175,55,0.45)',
            }}
          />
        </div>

        <Link
          href="/assinatura"
          className="btn-gold flex items-center justify-center gap-1.5 py-2 rounded-xl text-[11px] font-bold"
        >
          <Zap size={12} /> FAZER UPGRADE
        </Link>
      </div>

      <LimiteCotaModal
        open={modal.open}
        payload={modal.payload}
        onClose={modal.fechar}
        onComprarPacote={modal.comprarPacote}
        comprando={modal.comprando}
      />

      {modal.pix?.qrCode && (
        <div
          className="fixed bottom-4 right-4 z-[130] max-w-xs p-4 rounded-2xl text-xs"
          style={{
            background: '#1A1A1A',
            border: '1px solid rgba(212,175,55,0.4)',
            color: '#EEE',
          }}
        >
          <div className="font-bold mb-1">PIX — {modal.pix.label}</div>
          <div className="break-all text-[10px]" style={{ color: '#AAA' }}>
            {modal.pix.qrCode}
          </div>
          <div className="mt-2" style={{ color: '#888' }}>
            Aguardando pagamento…
          </div>
        </div>
      )}
    </>
  )
}

/** Dispara modal de limite a partir de qualquer página. */
export function emitirLimiteCota(detail: Record<string, unknown>) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('marple:limite-cota', { detail }))
}

export function refreshConsumo() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('marple:consumo-refresh'))
}
