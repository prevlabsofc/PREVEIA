'use client'

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'

/** Fonte 16px × line-height 1.5 = 24px por linha. */
const PX_POR_LINHA = 24
/** Padding vertical do textarea (12 + 12). */
const PAD_Y = 24
/** Adendo C: altura FIXA 2 linhas (sem auto-crescimento). */
const LINHAS_FIXAS = 2
const ALTURA_FIXA_PX = PAD_Y + PX_POR_LINHA * LINHAS_FIXAS

export type EstadoSugestaoUi = 'intacta' | 'editada' | 'apagada'

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'rows'> & {
  /**
   * @deprecated Preferir altura fixa de 2 linhas (adendo C). Mantido por compat.
   * 'curto' | 'longo' → ambos viram 2 linhas fixas.
   */
  variante?: 'curto' | 'longo'
  /** Contador quando maxLength definido. */
  mostrarContador?: boolean
  /** Texto-sugestão do modelo (para selo / restaurar / select-all). */
  sugestao?: string
  /** Estado da sugestão no rascunho. */
  estadoSugestao?: EstadoSugestaoUi | null
  /** Chamado quando o usuário restaura a sugestão. */
  onRestaurarSugestao?: () => void
  /**
   * Chamado ao mudar valor com o novo estado inferido
   * (intacta → editada / apagada).
   */
  onSugestaoEstadoChange?: (estado: EstadoSugestaoUi) => void
}

function renderComColchetes(texto: string): ReactNode {
  const parts = String(texto || '').split(/(\[[^\]]+\])/g)
  return parts.map((p, i) => {
    if (/^\[[^\]]+\]$/.test(p)) {
      return (
        <mark key={i} className="campo-texto-colchete">
          {p}
        </mark>
      )
    }
    return <span key={i}>{p}</span>
  })
}

/**
 * Textarea de largura total, altura FIXA 2 linhas, rolagem interna,
 * resize-y, Expandir. Suporte a texto-sugestão (selo, restaurar, select-all).
 */
export function CampoTextoLongo({
  className = '',
  variante: _variante = 'curto',
  mostrarContador = true,
  value,
  defaultValue,
  onChange,
  onFocus,
  onBlur,
  maxLength,
  id: idProp,
  sugestao,
  estadoSugestao = null,
  onRestaurarSugestao,
  onSugestaoEstadoChange,
  ...rest
}: Props) {
  void _variante
  const autoId = useId()
  const id = idProp || autoId
  const ref = useRef<HTMLTextAreaElement>(null)
  const mirrorRef = useRef<HTMLDivElement>(null)
  const [expandido, setExpandido] = useState(false)
  const [mounted, setMounted] = useState(false)
  const primeiroFocoRef = useRef(true)
  const scrollTopAntesFoco = useRef(0)

  const textoAtual = String(value ?? defaultValue ?? '')
  const temSugestao = Boolean(sugestao && sugestao.length > 0)
  const intacta =
    estadoSugestao === 'intacta' ||
    (estadoSugestao == null && temSugestao && textoAtual === sugestao)
  const mostrarSelo = temSugestao && intacta
  const podeRestaurar =
    temSugestao &&
    (estadoSugestao === 'editada' ||
      estadoSugestao === 'apagada' ||
      (estadoSugestao == null && textoAtual !== sugestao))
  const temColchetes = /\[[^\]]+\]/.test(textoAtual)
  const usarMirror = temColchetes

  useEffect(() => {
    setMounted(true)
  }, [])

  const syncMirrorScroll = useCallback(() => {
    const el = ref.current
    const mir = mirrorRef.current
    if (el && mir) mir.scrollTop = el.scrollTop
  }, [])

  const handleChange = useCallback(
    (e: ChangeEvent<HTMLTextAreaElement>) => {
      const next = e.target.value
      if (temSugestao && onSugestaoEstadoChange) {
        if (!next.trim()) onSugestaoEstadoChange('apagada')
        else if (sugestao && next === sugestao) onSugestaoEstadoChange('intacta')
        else onSugestaoEstadoChange('editada')
      }
      onChange?.(e)
    },
    [onChange, onSugestaoEstadoChange, sugestao, temSugestao],
  )

  const handleFocus = useCallback(
    (e: FocusEvent<HTMLTextAreaElement>) => {
      scrollTopAntesFoco.current = e.currentTarget.scrollTop
      // Select-all no 1º foco se sugestão intacta
      if (primeiroFocoRef.current && intacta && textoAtual) {
        primeiroFocoRef.current = false
        const el = e.currentTarget
        requestAnimationFrame(() => {
          el.select()
        })
      } else {
        primeiroFocoRef.current = false
        // Scroll até o cursor
        requestAnimationFrame(() => {
          const el = e.currentTarget
          const pos = el.selectionStart ?? 0
          // Aproxima: se caret no fim, scroll para baixo
          if (pos > textoAtual.length / 2) {
            el.scrollTop = el.scrollHeight
          }
          syncMirrorScroll()
        })
      }
      onFocus?.(e)
    },
    [intacta, onFocus, syncMirrorScroll, textoAtual],
  )

  const handleBlur = useCallback(
    (e: FocusEvent<HTMLTextAreaElement>) => {
      // Volta ao topo
      e.currentTarget.scrollTop = 0
      syncMirrorScroll()
      onBlur?.(e)
    },
    [onBlur, syncMirrorScroll],
  )

  const textarea = (
    <textarea
      {...rest}
      id={id}
      ref={ref}
      value={value}
      defaultValue={defaultValue}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onScroll={syncMirrorScroll}
      maxLength={maxLength}
      rows={LINHAS_FIXAS}
      className={`input-glass campo-texto-longo ${intacta ? 'campo-texto-sugestao-intacta' : ''} ${className}`.trim()}
      style={{
        height: ALTURA_FIXA_PX,
        minHeight: ALTURA_FIXA_PX,
        maxHeight: ALTURA_FIXA_PX,
        overflowX: 'hidden',
        overflowY: 'auto',
        resize: 'vertical',
        fontSize: 16,
        lineHeight: 1.5,
        padding: '12px 14px',
        width: '100%',
        color: usarMirror ? 'transparent' : undefined,
        caretColor: usarMirror ? 'var(--form-text, #18213A)' : undefined,
        ...(typeof rest.style === 'object' && rest.style ? rest.style : {}),
      }}
    />
  )

  return (
    <div
      className="campo-texto-longo-wrap"
      style={{ gridColumn: '1 / -1', width: '100%' }}
    >
      <div className="campo-texto-longo-toolbar">
        {mostrarSelo ? (
          <span className="campo-texto-selo-sugestao" title="Texto-sugestão do modelo">
            Sugestão
          </span>
        ) : null}
        {podeRestaurar && onRestaurarSugestao ? (
          <button
            type="button"
            className="campo-texto-restaurar"
            onClick={() => {
              onRestaurarSugestao()
              primeiroFocoRef.current = true
            }}
          >
            Restaurar sugestão
          </button>
        ) : null}
      </div>
      <div style={{ position: 'relative' }}>
        {usarMirror ? (
          <div
            ref={mirrorRef}
            className="campo-texto-longo-mirror"
            aria-hidden
            style={{
              height: ALTURA_FIXA_PX,
              minHeight: ALTURA_FIXA_PX,
              maxHeight: ALTURA_FIXA_PX,
            }}
          >
            {renderComColchetes(textoAtual)}
            {/* Espaço final para espelhar newline */}
            {textoAtual.endsWith('\n') ? '\n' : null}
          </div>
        ) : null}
        {textarea}
        <button
          type="button"
          className="campo-texto-expandir"
          onClick={() => setExpandido(true)}
          title="Expandir"
          aria-label="Expandir campo de texto"
        >
          Expandir
        </button>
      </div>
      {mostrarContador && maxLength != null ? (
        <p className="campo-texto-contador" aria-live="polite">
          {textoAtual.length}/{maxLength}
        </p>
      ) : null}
      {mounted && expandido
        ? createPortal(
            <div
              className="campo-texto-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Editar texto em tela cheia"
            >
              <div className="campo-texto-modal-bar">
                <span>Editar texto</span>
                <button type="button" onClick={() => setExpandido(false)}>
                  Fechar
                </button>
              </div>
              <textarea
                {...rest}
                value={value}
                defaultValue={defaultValue}
                onChange={handleChange}
                maxLength={maxLength}
                className="input-glass campo-texto-longo"
                style={{
                  flex: 1,
                  width: '100%',
                  minHeight: 0,
                  height: '100%',
                  fontSize: 16,
                  lineHeight: 1.5,
                  padding: 16,
                  resize: 'none',
                  overflow: 'auto',
                }}
                autoFocus
              />
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
