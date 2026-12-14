'use client'

import { useEffect, useState } from 'react'
import { useSelfieSrc } from '@/lib/selfie/useSelfieSrc'
import { urlFotoPerfil } from '@/lib/selfie/upload'
import { iniciaisNome } from '@/lib/nome-exibicao'

type Props = {
  selfieUrl?: string | null
  logoUrl?: string | null
  name?: string | null
  alt?: string
  className?: string
  style?: React.CSSProperties
  /** Fundo quando não há foto (iniciais). */
  fallbackClassName?: string
  fallbackStyle?: React.CSSProperties
}

/**
 * <img> seguro para selfie: assina path do bucket privado; onError → iniciais (sem retry).
 */
export function SelfieImg({
  selfieUrl,
  logoUrl,
  name,
  alt = '',
  className,
  style,
  fallbackClassName,
  fallbackStyle,
}: Props) {
  const raw = urlFotoPerfil(selfieUrl, logoUrl)
  const src = useSelfieSrc(raw)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [src])

  const show = Boolean(src) && !failed
  const initials = iniciaisNome(name || '') || '?'

  if (!show) {
    return (
      <span className={fallbackClassName || className} style={fallbackStyle || style} aria-hidden>
        {initials}
      </span>
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src!}
      alt={alt}
      className={className}
      style={style}
      onError={() => setFailed(true)}
    />
  )
}
