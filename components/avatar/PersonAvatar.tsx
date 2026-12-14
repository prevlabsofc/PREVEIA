'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { iniciaisNome } from '@/lib/nome-exibicao'
import {
  resolverAparenciaCargo,
  tamanhoBolinhaCargo,
} from '@/lib/role-color'
import { useSelfieSrc } from '@/lib/selfie/useSelfieSrc'

type Props = {
  name?: string | null
  src?: string | null
  size?: number
  /** Cor de office_roles.cor (ignorada se isOwner). */
  roleCor?: string | null
  roleNome?: string | null
  /** offices.owner_id do escritório ativo — força dourado. */
  isOwner?: boolean | null
  /** Fundo do avatar sem foto (ex.: cor do autor no chat). Default = cor do cargo. */
  accentColor?: string | null
  /** "!" vermelho no topo-direito (só o próprio usuário). */
  showCadastroIncompleto?: boolean
  /** Cor da borda da bolinha (fundo atrás do avatar). */
  surfaceColor?: string
  className?: string
  /** Se false, não mostra bolinha de cargo. */
  showRoleDot?: boolean
  initialsFallback?: string
  alt?: string
}

/**
 * Avatar de pessoa com bolinha de cor do cargo (canto inferior direito)
 * e aviso opcional de cadastro incompleto ("!" vermelho no topo-direito).
 */
export function PersonAvatar({
  name,
  src,
  size = 36,
  roleCor,
  roleNome,
  isOwner,
  accentColor = null,
  showCadastroIncompleto = false,
  surfaceColor = '#14120C',
  className = '',
  showRoleDot = true,
  initialsFallback,
  alt,
}: Props) {
  const { cor, nome } = resolverAparenciaCargo({ isOwner, roleCor, roleNome })
  const fill = accentColor || cor
  const dot = tamanhoBolinhaCargo(size)
  const tipId = useId()
  const [tipOpen, setTipOpen] = useState(false)
  const tipRef = useRef<HTMLSpanElement>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearClose = useCallback(() => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
  }, [])

  const openTip = useCallback(() => {
    clearClose()
    setTipOpen(true)
  }, [clearClose])

  const scheduleClose = useCallback(() => {
    clearClose()
    closeTimer.current = setTimeout(() => setTipOpen(false), 120)
  }, [clearClose])

  useEffect(() => () => clearClose(), [clearClose])

  useEffect(() => {
    if (!tipOpen) return
    function onDoc(e: MouseEvent | TouchEvent) {
      if (tipRef.current?.contains(e.target as Node)) return
      setTipOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('touchstart', onDoc)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('touchstart', onDoc)
    }
  }, [tipOpen])

  // Path de storage (ex. uuid/selfie.jpg) → URL assinada; nunca usa path cru como src.
  const resolvedSrc = useSelfieSrc(src)
  const [imgFailed, setImgFailed] = useState(false)
  const srcOk = Boolean(resolvedSrc) && !imgFailed

  useEffect(() => {
    setImgFailed(false)
  }, [resolvedSrc])

  const initials =
    initialsFallback ||
    iniciaisNome(name || '') ||
    (name
      ? name
          .split(/\s+/)
          .map((w) => w[0])
          .slice(0, 2)
          .join('')
          .toUpperCase()
      : '?')

  return (
    <span
      className={`relative inline-flex flex-shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <span
        className="rounded-full flex items-center justify-center font-bold overflow-hidden w-full h-full relative"
        style={{
          fontSize: size * 0.32,
          background: `linear-gradient(135deg, ${fill}, #B8941F)`,
          color: '#000',
          border: srcOk ? '1px solid rgba(212,175,55,0.25)' : 'none',
        }}
      >
        {/* Iniciais sempre por baixo — evita texto alt ("Mar") se a imagem quebrar */}
        <span aria-hidden className="absolute inset-0 flex items-center justify-center">
          {initials}
        </span>
        {srcOk ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={resolvedSrc!}
            alt={alt === undefined ? '' : alt}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              position: 'relative',
              zIndex: 1,
              background: surfaceColor,
            }}
            onError={() => setImgFailed(true)}
          />
        ) : null}
      </span>

      {showCadastroIncompleto && (
        <span
          className="absolute flex items-center justify-center font-black leading-none select-none"
          style={{
            top: -2,
            right: -2,
            width: Math.max(12, Math.round(size * 0.36)),
            height: Math.max(12, Math.round(size * 0.36)),
            borderRadius: 999,
            background: '#EF4444',
            color: '#fff',
            fontSize: Math.max(8, Math.round(size * 0.22)),
            boxShadow: `0 0 0 2px ${surfaceColor}`,
            zIndex: 2,
          }}
          title="Complete seu cadastro"
          aria-label="Complete seu cadastro"
          role="img"
        >
          !
        </span>
      )}

      {showRoleDot && (
        <span
          ref={tipRef}
          className="absolute rounded-full"
          style={{
            right: -1,
            bottom: -1,
            width: dot,
            height: dot,
            zIndex: 1,
            background: cor,
            boxShadow: `0 0 0 2px ${surfaceColor}`,
          }}
          role="img"
          tabIndex={0}
          aria-label={nome}
          aria-describedby={tipOpen ? tipId : undefined}
          title={nome}
          onMouseEnter={openTip}
          onMouseLeave={scheduleClose}
          onFocus={openTip}
          onBlur={scheduleClose}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setTipOpen((v) => !v)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              e.stopPropagation()
              setTipOpen((v) => !v)
            }
          }}
        >
          {tipOpen && (
            <span
              id={tipId}
              role="tooltip"
              className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[calc(100%+6px)] whitespace-nowrap rounded-md px-2 py-1 text-[10px] font-semibold z-50"
              style={{
                background:
                  surfaceColor === '#FFFFFF' || surfaceColor === '#fff'
                    ? '#1E1E1E'
                    : '#1A1A1A',
                color: '#F5F5F5',
                border: '1px solid rgba(255,255,255,0.12)',
                boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
              }}
            >
              {nome}
            </span>
          )}
        </span>
      )}
    </span>
  )
}
