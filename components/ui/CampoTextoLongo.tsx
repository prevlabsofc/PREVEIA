'use client'

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type TextareaHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'rows'> & {
  /** 'curto' ≈ 3 linhas (96px); 'longo' ≈ 6 linhas (180px). */
  variante?: 'curto' | 'longo'
  /** Contador quando maxLength definido. */
  mostrarContador?: boolean
}

function autoGrow(el: HTMLTextAreaElement | null) {
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
}

/**
 * Textarea de largura total, auto-grow, resize-y, botão Expandir (modal 100dvh).
 */
export function CampoTextoLongo({
  className = '',
  variante = 'curto',
  mostrarContador = true,
  value,
  defaultValue,
  onChange,
  maxLength,
  id: idProp,
  ...rest
}: Props) {
  const autoId = useId()
  const id = idProp || autoId
  const ref = useRef<HTMLTextAreaElement>(null)
  const [expandido, setExpandido] = useState(false)
  const [mounted, setMounted] = useState(false)
  const minPx = variante === 'longo' ? 180 : 96

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    autoGrow(ref.current)
  }, [value, defaultValue, expandido])

  const len = String(value ?? defaultValue ?? '').length

  const handleChange = useCallback(
    (e: ChangeEvent<HTMLTextAreaElement>) => {
      autoGrow(e.currentTarget)
      onChange?.(e)
    },
    [onChange],
  )

  const textarea = (
    <textarea
      {...rest}
      id={id}
      ref={ref}
      value={value}
      defaultValue={defaultValue}
      onChange={handleChange}
      maxLength={maxLength}
      className={`input-glass campo-texto-longo ${className}`.trim()}
      style={{
        minHeight: minPx,
        height: 'auto',
        overflow: 'hidden',
        resize: 'vertical',
        fontSize: 16,
        lineHeight: 1.5,
        padding: '12px 14px',
        width: '100%',
        ...(typeof rest.style === 'object' && rest.style ? rest.style : {}),
      }}
    />
  )

  return (
    <div className="campo-texto-longo-wrap" style={{ gridColumn: '1 / -1', width: '100%' }}>
      <div style={{ position: 'relative' }}>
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
          {len}/{maxLength}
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
                onChange={onChange}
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
