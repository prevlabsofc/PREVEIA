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
import { emitirLimitePlano } from '@/components/planos/LimitePlanoProvider'
import { useOfficeScope } from '@/components/office/OfficeProvider'
import { isAllOfficesSelection } from '@/lib/office-scope'
import { tipoCotaParaRecurso } from '@/lib/planos/plan-limite'
import type { TipoCota } from '@/lib/planos/limites'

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

  useEffect(() => {
    resetConsumoTentativas(CONSUMO_KEY)
    paradoRef.current = false
    void carregar()
    function onRefresh() {
      resetConsumoTentativas(CONSUMO_KEY)
      paradoRef.current = false
      void carregar()
    }
    window.addEventListener('marple:consumo-refresh', onRefresh)
    return () => {
      window.removeEventListener('marple:consumo-refresh', onRefresh)
    }
  }, [carregar])

  useEffect(() => {
    if (!consumo) return
    if (consumo.aviso100.length && !sessionStorage.getItem('marple_aviso100')) {
      sessionStorage.setItem('marple_aviso100', '1')
      const tipo = consumo.aviso100[0]! as TipoCota
      const recurso = tipoCotaParaRecurso(tipo)
      const barra =
        tipo === 'peticao'
          ? consumo.peticoes
          : tipo === 'mensagem'
            ? consumo.mensagens
            : tipo === 'anexo'
              ? consumo.anexos
              : consumo.contratos_ia
      emitirLimitePlano({
        code: 'PLAN_LIMIT_REACHED',
        recurso,
        plano_atual: consumo.plan,
        usado: barra?.usado ?? 0,
        limite: barra?.limite ?? 0,
        renova_em: null,
        escopo: consumo.escopoCota === 'office' ? 'escritorio' : 'usuario',
        pode_alterar_plano: true,
        codigo: 'cota_esgotada',
        tipo,
        podeComprarPacote: consumo.podeComprarPacote,
      })
    } else if (
      consumo.aviso80.length &&
      !sessionStorage.getItem('marple_aviso80')
    ) {
      sessionStorage.setItem('marple_aviso80', '1')
    }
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
    )
  }

  return (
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
  )
}

/** @deprecated Preferir emitirLimitePlano */
export { emitirLimitePlano as emitirLimiteCota } from '@/components/planos/LimitePlanoProvider'

export function refreshConsumo() {
  if (typeof window === 'undefined') return
  invalidateConsumoCache()
  window.dispatchEvent(new CustomEvent('marple:consumo-refresh'))
}
