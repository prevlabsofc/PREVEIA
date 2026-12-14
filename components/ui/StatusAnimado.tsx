'use client'

import { useEffect, useRef, useState } from 'react'

const TIMEOUT_PADRAO_MS = 60_000
const DEMORA_LEVE_PADRAO_MS = 20_000
const FADE_MS = 180
const PONTOS_MS = 420
const INTERVALO_PADRAO_MS = 2500

/** Aguardando / pós-envio. */
export const ETAPAS_CHAT_AGUARDANDO = [
  'Lendo sua mensagem…',
  'Organizando os dados…',
] as const

/** Validação de campos. */
export const ETAPAS_CHAT_VALIDANDO = [
  'Conferindo os campos obrigatórios…',
  'Verificando datas e valores…',
] as const

/** Geração / tool call. */
export const ETAPAS_CHAT_GERANDO = [
  'Montando a petição…',
  'Aplicando a matriz do modelo…',
  'Preenchendo a folha de rosto…',
  'Conferindo parágrafos e numeração…',
  'Gerando os arquivos…',
] as const

/** Reta final. */
export const ETAPAS_CHAT_FINALIZANDO = [
  'Finalizando o documento…',
] as const

/** Conjuntos em ordem temporal (sem voltar ao anterior). */
export const FASES_STATUS_CHAT = [
  ETAPAS_CHAT_AGUARDANDO,
  ETAPAS_CHAT_VALIDANDO,
  ETAPAS_CHAT_GERANDO,
  ETAPAS_CHAT_FINALIZANDO,
] as const

export type StatusChatFase = 'aguardando' | 'validando' | 'gerando' | 'finalizando'

export function etapasDaFaseChat(fase: StatusChatFase): readonly string[] {
  switch (fase) {
    case 'validando':
      return ETAPAS_CHAT_VALIDANDO
    case 'gerando':
      return ETAPAS_CHAT_GERANDO
    case 'finalizando':
      return ETAPAS_CHAT_FINALIZANDO
    case 'aguardando':
    default:
      return ETAPAS_CHAT_AGUARDANDO
  }
}

/** @deprecated Preferir etapasDaFaseChat — mantido p/ callers legados. */
export const ETAPAS_CHAT_MARPLE = [
  ...ETAPAS_CHAT_AGUARDANDO,
  ...ETAPAS_CHAT_VALIDANDO,
  'Consultando a base…',
  'Redigindo a resposta…',
] as const

export const ETAPAS_GERAR_PETICAO = [
  'Validando os dados…',
  'Preenchendo a matriz…',
  'Montando a folha de rosto…',
  'Conferindo a peça…',
  'Gerando o .docx…',
] as const

/** Etapas do fluxo Seguro-Defeso no chat Marple IA. */
export const ETAPAS_SEGURO_DEFESO_CHAT = [
  ...ETAPAS_CHAT_AGUARDANDO,
  ...ETAPAS_CHAT_VALIDANDO,
  ...ETAPAS_CHAT_GERANDO,
  ...ETAPAS_CHAT_FINALIZANDO,
] as const

export const ETAPAS_AVALIACAO_PECA = [
  'Lendo a peça…',
  'Identificando problemas…',
  'Checando a coerência…',
  'Conferindo valores e datas…',
  'Montando o relatório…',
] as const

export const ETAPAS_AJUSTAR_IA = [
  'Entendendo o pedido…',
  'Ajustando o trecho…',
  'Conferindo o resultado…',
] as const

export const ETAPAS_IMPORTAR_PDF = [
  'Lendo o PDF…',
  'Identificando os campos…',
  'Preenchendo o formulário…',
] as const

export type StatusAnimadoProps = {
  etapas: readonly string[] | string[]
  ativo: boolean
  intervaloMs?: number
  className?: string
  variante?: 'inline' | 'bloco'
  /**
   * Após este tempo sem novo evento → mensagemDemora (padrão 60s).
   * Reinicia quando `ultimoEventoAt` muda.
   */
  timeoutMs?: number
  mensagemDemora?: string
  /** Após este tempo sem novo evento → mensagemDemoraLeve (padrão 20s). */
  demoraLeveMs?: number
  mensagemDemoraLeve?: string
  /** Epoch ms do último evento do servidor — reinicia timers de demora. */
  ultimoEventoAt?: number
  /** `neutro` = spinner + cinza ~14px (chat); `ouro` = bolinha dourada (legado). */
  aparencia?: 'ouro' | 'neutro'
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

function chaveEtapas(etapas: readonly string[]): string {
  return etapas.join('\0')
}

/**
 * Indicador visual de espera com mensagens que ciclam sozinhas.
 * Não reflete progresso real — só acompanha o tempo de espera / fase.
 */
export function StatusAnimado({
  etapas,
  ativo,
  intervaloMs = INTERVALO_PADRAO_MS,
  className = '',
  variante = 'inline',
  timeoutMs = TIMEOUT_PADRAO_MS,
  mensagemDemora = 'Está demorando mais que o normal…',
  demoraLeveMs = DEMORA_LEVE_PADRAO_MS,
  mensagemDemoraLeve = 'Isso pode levar alguns segundos…',
  ultimoEventoAt = 0,
  aparencia = 'ouro',
}: StatusAnimadoProps) {
  const reduced = usePrefersReducedMotion()
  const etapasRef = useRef(etapas)
  etapasRef.current = etapas
  const etapasKey = chaveEtapas(etapas)

  const [indice, setIndice] = useState(0)
  const [nivelDemora, setNivelDemora] = useState<0 | 1 | 2>(0)
  const [textoExibido, setTextoExibido] = useState(() => etapas[0] ?? '')
  const [visivel, setVisivel] = useState(true)
  const [nPontos, setNPontos] = useState(1)
  const primeiraTrocaRef = useRef(true)
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!ativo) return
    primeiraTrocaRef.current = true
    setIndice(0)
    setNivelDemora(0)
    setVisivel(true)
    setTextoExibido(etapasRef.current[0] ?? '')
    setNPontos(1)
  }, [ativo, ultimoEventoAt])

  // Troca de conjunto de frases (fase): reinicia índice, sem misturar com o anterior.
  useEffect(() => {
    if (!ativo) return
    primeiraTrocaRef.current = true
    setIndice(0)
    setVisivel(true)
    setTextoExibido(etapasRef.current[0] ?? '')
  }, [ativo, etapasKey])

  useEffect(() => {
    if (!ativo || nivelDemora > 0) return
    const total = etapasRef.current.length
    if (total <= 1) return

    const id = setInterval(() => {
      setIndice((prev) => {
        const lista = etapasRef.current
        const n = lista.length
        if (n <= 1) return 0
        if (prev < n - 1) return prev + 1
        // Cicla sem repetir a mesma frase em sequência.
        let next = Math.floor(Math.random() * n)
        if (next === prev) next = (prev + 1) % n
        return next
      })
    }, intervaloMs)

    return () => clearInterval(id)
  }, [ativo, nivelDemora, intervaloMs, etapasKey])

  useEffect(() => {
    if (!ativo) return
    setNivelDemora(0)
    const timers: ReturnType<typeof setTimeout>[] = []
    if (demoraLeveMs > 0) {
      timers.push(
        setTimeout(() => {
          setNivelDemora((n) => (n < 1 ? 1 : n))
        }, demoraLeveMs),
      )
    }
    if (timeoutMs > 0) {
      timers.push(
        setTimeout(() => {
          setNivelDemora(2)
        }, timeoutMs),
      )
    }
    return () => {
      for (const t of timers) clearTimeout(t)
    }
  }, [ativo, timeoutMs, demoraLeveMs, ultimoEventoAt])

  const etapaAtual =
    etapas[Math.min(indice, Math.max(0, etapas.length - 1))] ?? ''

  const textoAlvo =
    nivelDemora >= 2
      ? mensagemDemora
      : nivelDemora === 1
        ? mensagemDemoraLeve
        : etapaAtual

  useEffect(() => {
    if (!ativo) return

    if (fadeTimerRef.current) {
      clearTimeout(fadeTimerRef.current)
      fadeTimerRef.current = null
    }

    if (reduced || primeiraTrocaRef.current) {
      primeiraTrocaRef.current = false
      setTextoExibido(textoAlvo)
      setVisivel(true)
      return
    }

    setVisivel(false)
    fadeTimerRef.current = setTimeout(() => {
      setTextoExibido(textoAlvo)
      setVisivel(true)
      fadeTimerRef.current = null
    }, FADE_MS)

    return () => {
      if (fadeTimerRef.current) {
        clearTimeout(fadeTimerRef.current)
        fadeTimerRef.current = null
      }
    }
  }, [ativo, textoAlvo, reduced])

  useEffect(() => {
    if (!ativo) return
    if (reduced) {
      setNPontos(0)
      return
    }
    // Frases já terminam com "…" — não anima pontos extras no modo neutro.
    if (aparencia === 'neutro') {
      setNPontos(0)
      return
    }
    const id = setInterval(() => {
      setNPontos((n) => (n % 3) + 1)
    }, PONTOS_MS)
    return () => clearInterval(id)
  }, [ativo, reduced, aparencia])

  if (!ativo) return null

  const isBloco = variante === 'bloco'
  const isNeutro = aparencia === 'neutro'
  const corTexto = isNeutro
    ? 'var(--text-muted, #9CA3AF)'
    : 'var(--gold, #D4AF37)'

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={`status-animado flex items-center gap-2 ${
        isBloco ? 'justify-center flex-col text-center py-2' : ''
      } ${className}`.trim()}
      style={{ color: corTexto }}
    >
      {isNeutro ? (
        <span
          aria-hidden
          className={`inline-block flex-shrink-0 rounded-full border-2 border-current border-t-transparent ${
            reduced ? '' : 'animate-spin'
          }`}
          style={{
            width: isBloco ? 14 : 12,
            height: isBloco ? 14 : 12,
            opacity: 0.7,
            marginBottom: isBloco ? 6 : 0,
            animationDuration: reduced ? undefined : '0.8s',
          }}
        />
      ) : (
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
      )}
      <span
        className={
          isNeutro
            ? 'text-[14px] font-normal leading-snug'
            : isBloco
              ? 'text-sm font-medium'
              : 'text-xs font-medium'
        }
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
          {nPontos > 0 ? <span>{'.'.repeat(nPontos)}</span> : null}
        </span>
      </span>
    </div>
  )
}
