'use client'

import { Mic, MicOff } from 'lucide-react'
import { useSpeechDictation } from '@/lib/hooks/useSpeechDictation'

type Props = {
  onTexto: (transcript: string) => void
  isLight?: boolean
  className?: string
  size?: number
  title?: string
}

/** Botão de microfone — oculto se o navegador não tiver Web Speech API. */
export function VoiceDictationButton({
  onTexto,
  isLight = false,
  className = '',
  size = 18,
  title,
}: Props) {
  const { dictando, suportado, toggle } = useSpeechDictation({ onTexto })

  if (!suportado) return null

  return (
    <button
      type="button"
      aria-label={dictando ? 'Parar ditado' : 'Ditado por voz'}
      title={title || (dictando ? 'Parar ditado' : 'Ditado por voz (pt-BR)')}
      onClick={toggle}
      className={className}
      style={{
        color: dictando ? '#D4AF37' : isLight ? '#6B6457' : '#9CA3AF',
      }}
    >
      {dictando ? <MicOff size={size} /> : <Mic size={size} />}
    </button>
  )
}
