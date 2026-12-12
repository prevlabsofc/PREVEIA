'use client'

/**
 * Ditado por voz via Web Speech API (pt-BR).
 * Se o navegador não suportar, `suportado` fica false — esconder o botão.
 */

import { useCallback, useEffect, useRef, useState } from 'react'

type SpeechRec = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult:
    | ((ev: {
        resultIndex: number
        results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>
      }) => void)
    | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

function getSpeechRecognitionCtor(): (new () => SpeechRec) | null {
  if (typeof window === 'undefined') return null
  const w = window as Window & {
    SpeechRecognition?: new () => SpeechRec
    webkitSpeechRecognition?: new () => SpeechRec
  }
  return w.SpeechRecognition || w.webkitSpeechRecognition || null
}

export function speechRecognitionDisponivel(): boolean {
  return Boolean(getSpeechRecognitionCtor())
}

export function useSpeechDictation(opts: {
  onTexto: (transcript: string) => void
  lang?: string
}) {
  const [dictando, setDictando] = useState(false)
  const [suportado, setSuportado] = useState(false)
  const recognitionRef = useRef<SpeechRec | null>(null)
  const onTextoRef = useRef(opts.onTexto)
  onTextoRef.current = opts.onTexto

  useEffect(() => {
    setSuportado(speechRecognitionDisponivel())
    return () => {
      recognitionRef.current?.stop()
      recognitionRef.current = null
    }
  }, [])

  const parar = useCallback(() => {
    recognitionRef.current?.stop()
    recognitionRef.current = null
    setDictando(false)
  }, [])

  const toggle = useCallback(() => {
    const SR = getSpeechRecognitionCtor()
    if (!SR) return

    if (dictando && recognitionRef.current) {
      parar()
      return
    }

    const rec = new SR()
    rec.lang = opts.lang || 'pt-BR'
    rec.interimResults = true
    rec.continuous = false
    rec.onresult = (ev) => {
      let texto = ''
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const item = ev.results[i]
        texto += item[0]?.transcript || ''
      }
      const t = texto.trim()
      if (t) onTextoRef.current(t)
    }
    rec.onerror = () => {
      setDictando(false)
      recognitionRef.current = null
    }
    rec.onend = () => {
      setDictando(false)
      recognitionRef.current = null
    }
    recognitionRef.current = rec
    setDictando(true)
    try {
      rec.start()
    } catch {
      setDictando(false)
      recognitionRef.current = null
    }
  }, [dictando, opts.lang, parar])

  return { dictando, suportado, toggle, parar }
}
