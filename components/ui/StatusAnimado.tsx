'use client'

import { useEffect, useRef, useState } from 'react'

const TIMEOUT_PADRAO_MS = 90_000
const FADE_MS = 180
const PONTOS_MS = 420

export const ETAPAS_CHAT_MARPLE = [
  'Pensando',
  'Lendo sua pergunta',
  'Consultando a base',
  'Redigindo a resposta',
] as const

export const ETAPAS_GERAR_PETICAO = [
  'Validando os dados',
  'Preenchendo a matriz',
  'Montando a folha de rosto',
  'Conferindo a peça',
  'Gerando o .docx',
] as const

/** Etapas do fluxo Seguro-Defeso no chat Marple IA. */
export const ETAPAS_SEGURO_DEFESO_CHAT = [
  'Lendo os dados',
  'Validando',
  'Preenchendo a matriz',
  'Montando a folha de rosto',
  'Gerando o .docx',
] as const

export const ETAPAS_AVALIACAO_PECA = [
  'Lendo a peça',
  'Identificando problemas',
  'Checando a coerência',
  'Conferindo valores e datas',
  'Montando o relatório',
] as const

export const ETAPAS_AJUSTAR_IA = [
  'Entendendo o pedido',
  'Ajustando o trecho',
  'Conferindo o resultado',
] as const

export const ETAPAS_IMPORTAR_PDF = [
  'Lendo o PDF',
  'Identificando os campos',
  'Preenchendo o formulário',
] as const

export type StatusAnimadoProps = {
  etapas: readonly string[] | string[]
  ativo: boolean
  intervaloMs?: number
  className?: string
  variante?: 'inline' | 'bloco'
  /** Após este tempo, troca para mensagemDemora (padrão 90s). */
  timeoutMs?: number
  mensagemDemora?: string
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  return reduced
}

/**
 * Indicador visual de espera com mensagens que ciclam sozinhas.
 * Não reflete progresso real — só acompanha o tempo de espera.
 */
export function StatusAnimado({
  etapas,
  ativo,
  intervaloMs = 2200,
  className = '',
  variante = 'inline',
  timeoutMs = TIMEOUT_PADRAO_MS,
  mensagemDemora = 'Está demorando mais que o normal',
}: StatusAnimadoProps) {
  const reduced = usePrefersReducedMotion()
  const etapasRef = useRef(etapas)
  etapasRef.current = etapas

  const [indice, setIndice] = useState(0)
  const [demorando, setDemorando] = useState(false)
  const [textoExibido, setTextoExibido] = useState(() => etapas[0] ?? '')
  const [visivel, setVisivel] = useState(true)
  const [nPontos, setNPontos] = useState(1)
  const primeiraTrocaRef = useRef(true)
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!ativo) return
    primeiraTrocaRef.current = true
    setIndice(0)
    setDemorando(false)
    setVisivel(true)
    setTextoExibido(etapasRef.current[0] ?? '')
    setNPontos(1)
  }, [ativo])

  useEffect(() => {
    if (!ativo || demorando) return
    const total = etapasRef.current.length
    if (total <= 1) return

    const id = setInterval(() => {
      setIndice((prev) => {
        if (prev >= etapasRef.current.length - 1) return prev
        return prev + 1
      })
    }, intervaloMs)

    return () => clearInterval(id)
  }, [ativo, demorando, intervaloMs])

  useEffect(() => {
    if (!ativo) return
    if (timeoutMs <= 0) return

    const id = setTimeout(() => {
      setDemorando(true)
    }, timeoutMs)

    return () => clearTimeout(id)
  }, [ativo, timeoutMs])

  const etapaAtual =
    etapas[Math.min(indice, Math.max(0, etapas.length - 1))] ?? ''

  useEffect(() => {
    if (!ativo) return
    const alvo = demorando ? mensagemDemora : etapaAtual

    if (fadeTimerRef.current) {
      clearTimeout(fadeTimerRef.current)
      fadeTimerRef.current = null
    }

    if (reduced || primeiraTrocaRef.current) {
      primeiraTrocaRef.current = false
      setTextoExibido(alvo)
      setVisivel(true)
      return
    }

    setVisivel(false)
    fadeTimerRef.current = setTimeout(() => {
      setTextoExibido(alvo)
      setVisivel(true)
      fadeTimerRef.current = null
    }, FADE_MS)

    return () => {
      if (fadeTimerRef.current) {
        clearTimeout(fadeTimerRef.current)
        fadeTimerRef.current = null
      }
    }
  }, [ativo, demorando, etapaAtual, mensagemDemora, reduced])

  useEffect(() => {
    if (!ativo) return
    if (reduced) {
      setNPontos(3)
      return
    }
    const id = setInterval(() => {
      setNPontos((n) => (n % 3) + 1)
    }, PONTOS_MS)
    return () => clearInterval(id)
  }, [ativo, reduced])

  if (!ativo) return null

  const isBloco = variante === 'bloco'

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={`status-animado flex items-center gap-2 ${
        isBloco ? 'justify-center flex-col text-center py-2' : ''
      } ${className}`.trim()}
      style={{ color: 'var(--gold, #D4AF37)' }}
    >
      <span
        aria-hidden
        className={`inline-block rounded-full flex-shrink-0 ${
          reduced ? '' : 'animate-pulse'
        }`}
        style={{
          width: isBloco ? 10 : 8,
          height: isBloco ? 10 : 8,
          background: 'var(--gold, #D4AF37)',
          boxShadow: '0 0 10px rgba(212,175,55,0.45)',
          marginBottom: isBloco ? 6 : 0,
        }}
      />
      <span
        className={isBloco ? 'text-sm font-medium' : 'text-xs font-medium'}
        style={{
          opacity: visivel ? 1 : 0,
          transform: reduced
            ? undefined
            : `translateY(${visivel ? 0 : 6}px)`,
          transition: reduced
            ? undefined
            : `opacity ${FADE_MS}ms ease, transform ${FADE_MS}ms ease`,
        }}
      >
        <span className="sr-only">{textoExibido}</span>
        <span aria-hidden>
          {textoExibido}
          <span>{'.'.repeat(reduced ? 3 : nPontos)}</span>
        </span>
      </span>
    </div>
  )
}
