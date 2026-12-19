'use client'

import { useCallback, useState } from 'react'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  LifeBuoy,
  RefreshCw,
  WifiOff,
  X,
} from 'lucide-react'
import type { RelatorioErro } from '@/lib/erros/tipos'
import { enviarErroAoSuporte } from '@/lib/erros/registrar'
import { capturarTelaMascarada } from '@/components/feedback/capturar-tela'

export type ErroAvisoCardProps = {
  relatorio: RelatorioErro
  isLight?: boolean
  compact?: boolean
  onRetry?: () => void
  onClose?: () => void
  /** Tela cheia (error boundary) vs toast. */
  variante?: 'toast' | 'tela'
}

function IconePorTipo({ tipo }: { tipo: RelatorioErro['tipo'] }) {
  if (tipo === 'NET') return <WifiOff size={18} aria-hidden />
  return <AlertTriangle size={18} aria-hidden />
}

export function ErroAvisoCard({
  relatorio,
  isLight = false,
  compact = false,
  onRetry,
  onClose,
  variante = 'toast',
}: ErroAvisoCardProps) {
  const [detalhesAbertos, setDetalhesAbertos] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [enviadoMsg, setEnviadoMsg] = useState<string | null>(null)
  const [fazendo, setFazendo] = useState('')
  const [mostrarCampoFazendo, setMostrarCampoFazendo] = useState(false)

  const bg = isLight ? '#FFFFFF' : '#141414'
  const text = isLight ? '#1E1E1E' : '#F5F0E6'
  const muted = isLight ? '#6B7280' : '#9CA3AF'
  const border = isLight ? '1px solid #E8E4DC' : '1px solid rgba(212,175,55,0.28)'
  const accent = '#D4AF37'
  const danger = isLight ? '#B91C1C' : '#F87171'

  const textoDetalhes = [
    `Código: ${relatorio.codigo}`,
    `Tipo: ${relatorio.tipo}`,
    `Título: ${relatorio.titulo}`,
    `Tela: ${relatorio.rotaTela || '—'}`,
    `API: ${relatorio.metodo || '—'} ${relatorio.rotaApi || '—'}`,
    `Status: ${relatorio.statusHttp ?? '—'}`,
    `Horário (Brasília): ${relatorio.horarioBrasilia}`,
    `Versão: ${relatorio.versaoApp || '—'}`,
    `Navegador: ${relatorio.navegador || '—'}`,
    `User: ${relatorio.userId || '—'}`,
    `Escritório: ${relatorio.officeId || '—'}`,
    `Sentry: ${relatorio.sentryEventId || '—'}`,
    `Técnico: ${relatorio.mensagemTecnica || '—'}`,
  ].join('\n')

  const copiar = useCallback(
    async (texto: string) => {
      try {
        await navigator.clipboard.writeText(texto)
        setCopiado(true)
        window.setTimeout(() => setCopiado(false), 1600)
      } catch {
        /* ignore */
      }
    },
    [],
  )

  const enviarSuporte = useCallback(async () => {
    if (enviando) return
    setEnviando(true)
    setEnviadoMsg(null)

    let screenshot: string | null = null
    const querPrint = window.confirm(
      'O print pode conter dados da tela. Enviar mesmo assim?',
    )
    if (querPrint) {
      screenshot = await capturarTelaMascarada()
    }

    const result = await enviarErroAoSuporte({
      relatorio,
      oQueEstavaFazendo: fazendo.trim() || undefined,
      screenshotData: screenshot,
    })

    setEnviando(false)
    if (result.ok) {
      setEnviadoMsg('Enviado ao suporte. Obrigado!')
    } else {
      setEnviadoMsg(result.error)
    }
  }, [enviando, fazendo, relatorio])

  const metaLinha = [
    relatorio.rotaTela || '—',
    relatorio.horarioBrasilia,
    relatorio.versaoApp ? `v${relatorio.versaoApp}` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div
      role="alert"
      aria-live="assertive"
      data-marple-erro-aviso="1"
      className={
        variante === 'tela'
          ? 'w-full max-w-lg mx-auto rounded-2xl p-5'
          : 'w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl p-4 shadow-xl'
      }
      style={{
        background: bg,
        color: text,
        border,
        boxShadow:
          variante === 'toast'
            ? '0 16px 48px rgba(0,0,0,0.35)'
            : '0 8px 32px rgba(0,0,0,0.2)',
      }}
    >
      <div className="flex items-start gap-3">
        <div
          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
          style={{ background: 'rgba(212,175,55,0.14)', color: accent }}
        >
          <IconePorTipo tipo={relatorio.tipo} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-semibold leading-snug" style={{ color: text }}>
              {relatorio.titulo}
            </p>
            {onClose && (
              <button
                type="button"
                aria-label="Fechar aviso"
                onClick={onClose}
                className="shrink-0 rounded-lg p-1 opacity-70 hover:opacity-100"
                style={{ color: muted }}
              >
                <X size={16} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void copiar(relatorio.codigo)}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[13px] font-bold tracking-wide"
            style={{
              background: isLight ? 'rgba(185,28,28,0.08)' : 'rgba(248,113,113,0.12)',
              color: danger,
              border: `1px solid ${isLight ? 'rgba(185,28,28,0.2)' : 'rgba(248,113,113,0.28)'}`,
            }}
            title="Copiar código do erro"
          >
            {relatorio.codigo}
            {copiado ? <Check size={13} /> : <Copy size={13} />}
          </button>

          <p className="mt-2 text-[11px] leading-relaxed" style={{ color: muted }}>
            {metaLinha}
          </p>
        </div>
      </div>

      {mostrarCampoFazendo && (
        <label className="mt-3 block">
          <span className="text-[11px]" style={{ color: muted }}>
            O que você estava fazendo? (opcional)
          </span>
          <textarea
            value={fazendo}
            onChange={(e) => setFazendo(e.target.value)}
            rows={2}
            maxLength={2000}
            className="mt-1 w-full resize-none rounded-lg px-2.5 py-2 text-xs"
            style={{
              background: isLight ? '#F8F8F8' : '#0A0A0A',
              color: text,
              border: isLight ? '1px solid #E5E5E5' : '1px solid #2A2A2A',
            }}
          />
        </label>
      )}

      <div className={`mt-3 flex flex-wrap gap-2 ${compact ? '' : ''}`}>
        {relatorio.podeTentarDeNovo && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold"
            style={{ background: accent, color: '#0A0A0A' }}
          >
            <RefreshCw size={13} /> Tentar de novo
          </button>
        )}
        <button
          type="button"
          onClick={() => void copiar(textoDetalhes)}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
          style={{
            color: text,
            border: isLight ? '1px solid #E5E5E5' : '1px solid #333',
          }}
        >
          <Copy size={13} /> Copiar detalhes
        </button>
        <button
          type="button"
          disabled={enviando}
          onClick={() => {
            if (!mostrarCampoFazendo) {
              setMostrarCampoFazendo(true)
              return
            }
            void enviarSuporte()
          }}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
          style={{
            color: accent,
            border: '1px solid rgba(212,175,55,0.35)',
            opacity: enviando ? 0.6 : 1,
          }}
        >
          <LifeBuoy size={13} />
          {enviando
            ? 'Enviando…'
            : mostrarCampoFazendo
              ? 'Enviar ao suporte'
              : 'Enviar ao suporte'}
        </button>
      </div>

      {enviadoMsg && (
        <p className="mt-2 text-[11px]" style={{ color: muted }}>
          {enviadoMsg}
        </p>
      )}

      <button
        type="button"
        onClick={() => setDetalhesAbertos((v) => !v)}
        className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium"
        style={{ color: muted }}
        aria-expanded={detalhesAbertos}
      >
        Ver detalhes técnicos
        {detalhesAbertos ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
      </button>

      {detalhesAbertos && (
        <pre
          className="mt-2 max-h-40 overflow-auto rounded-lg p-2.5 text-[10px] leading-relaxed whitespace-pre-wrap break-all"
          style={{
            background: isLight ? '#F5F5F5' : '#0A0A0A',
            color: muted,
            border: isLight ? '1px solid #EEE' : '1px solid #222',
          }}
        >
          {textoDetalhes}
        </pre>
      )}
    </div>
  )
}
