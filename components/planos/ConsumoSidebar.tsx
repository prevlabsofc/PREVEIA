'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Zap } from 'lucide-react'
import type { CotaConsumoResumo } from '@/lib/planos/cota'
import {
  consumoDeveParar,
  fetchConsumoComLimite,
  resetConsumoTentativas,
} from '@/lib/planos/consumo-fetch'
import { ehAcessoBloqueadoPorTrial } from '@/lib/planos/plano-efetivo'
import { invalidateConsumoCache } from '@/lib/session-cache'
import { LimiteCotaModal, useLimiteCotaModal } from '@/components/planos/LimiteCotaModal'
import { useOfficeScope } from '@/components/office/OfficeProvider'
import { isAllOfficesSelection } from '@/lib/office-scope'

type ConsumoApi = CotaConsumoResumo & {
  podeComprarPacote?: boolean
  ilimitado?: boolean
  rotuloUso?: string
  indisponivel?: boolean
}

type Props = {
  collapsed: boolean
  isLight?: boolean
}

const CONSUMO_KEY = 'sidebar'

export function ConsumoSidebar({ collapsed, isLight }: Props) {
  const [consumo, setConsumo] = useState<ConsumoApi | null>(null)
  const [consumoIndisponivel, setConsumoIndisponivel] = useState(false)
  const [consumoMotivo, setConsumoMotivo] = useState('Consumo indisponível')
  const modal = useLimiteCotaModal()
  const { selectedOfficeId } = useOfficeScope()
  const paradoRef = useRef(false)

  const officeIdEfetivo =
    selectedOfficeId && !isAllOfficesSelection(selectedOfficeId)
      ? selectedOfficeId
      : null

  const carregar = useCallback(async () => {
    if (paradoRef.current || consumoDeveParar(CONSUMO_KEY)) {
      paradoRef.current = true
      return
    }
    try {
      const officeHeader = officeIdEfetivo
        ? { 'x-office-id': officeIdEfetivo }
        : undefined
      const result = await fetchConsumoComLimite(CONSUMO_KEY, {
        headers: officeHeader,
        officeId: officeIdEfetivo,
      })
      if (!result) {
        paradoRef.current = true
        setConsumoIndisponivel(true)
        return
      }
      const data = (result.data || {}) as ConsumoApi & {
        motivoCurto?: string
        isSuperAdmin?: boolean
        erro?: string
      }
      if (!result.ok || data.indisponivel) {
        setConsumoMotivo(
          data.isSuperAdmin && (data.motivoCurto || data.erro)
            ? String(data.motivoCurto || data.erro)
            : 'Consumo indisponível',
        )
        setConsumoIndisponivel(true)
        setConsumo(null)
        if (consumoDeveParar(CONSUMO_KEY)) paradoRef.current = true
        return
      }
      setConsumo(data as ConsumoApi)
      setConsumoIndisponivel(false)
      paradoRef.current = false
    } catch {
      setConsumoMotivo('Consumo indisponível')
      setConsumoIndisponivel(true)
      if (consumoDeveParar(CONSUMO_KEY)) paradoRef.current = true
    }
  }, [officeIdEfetivo])

  // 1x ao montar / troca de escritório + após petição/mensagem (evento). Sem polling.
  useEffect(() => {
    resetConsumoTentativas(CONSUMO_KEY)
    paradoRef.current = false
    void carregar()
    function onRefresh() {
      resetConsumoTentativas(CONSUMO_KEY)
      paradoRef.current = false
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
  const ilimitado =
    Boolean(consumo?.ilimitado) ||
    consumo?.plan === 'enterprise' ||
    consumo?.rotuloUso === 'Uso ilimitado'
  const trialExpirado = ehAcessoBloqueadoPorTrial({
    plan: consumo?.plan,
    trialExpirado: consumo?.trialExpirado,
  })
  const isUrgent =
    !ilimitado &&
    (trialExpirado ||
      (pet != null && pet.usado >= pet.limite) ||
      (msg != null && msg.usado >= msg.limite))
  const near =
    !ilimitado &&
    ((pet != null && pet.limite > 0 && pet.usado / pet.limite >= 0.8) ||
      (msg != null && msg.limite > 0 && msg.usado / msg.limite >= 0.8))

  const borderNeutral = isLight ? '#EDEDED' : 'rgba(255,255,255,0.10)'
  const borderAlert = isUrgent
    ? isLight
      ? 'rgba(239,68,68,0.45)'
      : 'rgba(239,68,68,0.4)'
    : near
      ? isLight
        ? 'rgba(245,158,11,0.5)'
        : 'rgba(245,158,11,0.4)'
      : borderNeutral
  const bg = isUrgent
    ? isLight
      ? '#FEE2E2'
      : 'rgba(239,68,68,0.08)'
    : near
      ? isLight
        ? '#FFF8E8'
        : 'rgba(245,158,11,0.06)'
      : isLight
        ? 'rgba(0,0,0,0.02)'
        : 'rgba(255,255,255,0.03)'
  const muted = isLight ? '#8A8A8A' : '#888'
  const body = isLight ? '#3F3F3F' : '#CFCFCF'
  const track = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)'
  const barColor = isUrgent
    ? 'linear-gradient(90deg, #EF4444, #F87171)'
    : near
      ? 'linear-gradient(90deg, #F59E0B, #FBBF24)'
      : 'linear-gradient(90deg, #D4AF37, #F0D060)'
  const pct =
    pet && pet.limite > 0 ? Math.min((pet.usado / pet.limite) * 100, 100) : 0

  // Sidebar recolhida: só ícone + tooltip — nunca texto «Teste encerrado» na barra estreita.
  if (collapsed) {
    const tooltip = trialExpirado
      ? 'Teste encerrado — ver planos'
      : ilimitado
        ? 'Uso ilimitado'
        : isUrgent
          ? 'Limite atingido — ver Meu plano'
          : near
            ? 'Consumo perto do limite'
            : 'Consumo'
    return (
      <>
        <Link
          href={trialExpirado ? '/assinatura' : '/assinatura#meu-plano'}
          title={tooltip}
          aria-label={tooltip}
          data-tour="consumo"
          className="mx-auto mb-2 w-8 h-8 rounded-xl flex items-center justify-center"
          style={{
            background: isUrgent
              ? 'rgba(239,68,68,0.18)'
              : near
                ? 'rgba(245,158,11,0.14)'
                : isLight
                  ? 'rgba(0,0,0,0.04)'
                  : 'rgba(255,255,255,0.05)',
            border: `1px solid ${borderAlert}`,
            color: isUrgent ? '#F87171' : near ? '#F59E0B' : '#D4AF37',
          }}
        >
          {trialExpirado || isUrgent ? (
            <AlertTriangle size={14} />
          ) : (
            <Zap size={14} />
          )}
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
      <Link
        href="/assinatura#meu-plano"
        data-tour="consumo"
        className="mx-3 mb-2 block transition-opacity hover:opacity-95"
        style={{
          padding: '10px 12px',
          borderRadius: 12,
          maxHeight: 72,
          background: bg,
          border: `1px solid ${borderAlert}`,
        }}
      >
        <div className="flex items-center justify-between mb-1">
          <span
            className="font-semibold tracking-[0.08em] uppercase"
            style={{ color: muted, fontSize: 11, lineHeight: 1 }}
          >
            Consumo
          </span>
          {near && !isUrgent && (
            <span className="text-[9px] font-semibold" style={{ color: '#F59E0B' }}>
              80%+
            </span>
          )}
          {isUrgent && !trialExpirado && (
            <span className="text-[9px] font-semibold" style={{ color: '#EF4444' }}>
              Limite
            </span>
          )}
          {trialExpirado && (
            <span className="text-[9px] font-semibold" style={{ color: '#EF4444' }}>
              Teste
            </span>
          )}
        </div>

        {consumoIndisponivel && !consumo ? (
          <div className="text-[12px] leading-tight truncate" style={{ color: muted }}>
            {consumoMotivo}
          </div>
        ) : trialExpirado ? (
          <div className="text-[12px] font-medium leading-tight truncate" style={{ color: '#EF4444' }}>
            Ver planos
          </div>
        ) : ilimitado ? (
          <div className="text-[12px] font-medium leading-tight" style={{ color: body }}>
            Uso ilimitado
          </div>
        ) : (
          <>
            <div
              className="w-full rounded-full mb-1"
              style={{ height: 4, background: track }}
            >
              <div
                className="h-full rounded-full"
                style={{ width: `${pct}%`, background: barColor }}
              />
            </div>
            <div
              className="leading-tight truncate"
              style={{ color: body, fontSize: 12 }}
            >
              {pet?.usado ?? '—'}/{pet?.limite ?? '—'} petições · {msg?.usado ?? '—'}/
              {msg?.limite ?? '—'} msgs
            </div>
            {/* TODO-INTEGRACAO: barras pdfs/armazenamento no Meu plano (/assinatura#meu-plano) */}
            {(near || isUrgent) && (
              <div
                className="mt-0.5 text-[10px] font-semibold truncate"
                style={{ color: isUrgent ? '#EF4444' : '#F59E0B' }}
              >
                Ver Meu plano · pacote ou upgrade
              </div>
            )}
          </>
        )}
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

/** Dispara modal de limite a partir de qualquer página. */
export function emitirLimiteCota(detail: Record<string, unknown>) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('marple:limite-cota', { detail }))
}

export function refreshConsumo() {
  if (typeof window === 'undefined') return
  invalidateConsumoCache()
  window.dispatchEvent(new CustomEvent('marple:consumo-refresh'))
}
