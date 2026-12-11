'use client'

import { useState } from 'react'
import {
  Check,
  Copy,
  MoreHorizontal,
  Share2,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react'
import { showToast } from '@/lib/ui/toast'

type Props = {
  content: string
  isLight: boolean
}

export function IaAssistantActions({ content, isLight }: Props) {
  const [copied, setCopied] = useState(false)
  const [liked, setLiked] = useState<'up' | 'down' | null>(null)
  const muted = isLight ? '#8A8578' : '#8B909A'

  async function copiar() {
    try {
      await navigator.clipboard.writeText(content)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      showToast('Não foi possível copiar', 'erro')
    }
  }

  async function compartilhar() {
    try {
      if (navigator.share) {
        await navigator.share({ text: content })
        return
      }
      await navigator.clipboard.writeText(content)
      showToast('Texto copiado para compartilhar', 'ok')
    } catch {
      /* usuário cancelou share */
    }
  }

  const btn =
    'w-8 h-8 rounded-full flex items-center justify-center transition-colors active:scale-95'

  return (
    <div className="flex items-center gap-0.5 mt-2 -ml-1">
      <button
        type="button"
        className={btn}
        style={{ color: copied ? '#D4AF37' : muted }}
        aria-label="Copiar"
        onClick={() => void copiar()}
      >
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>
      <button
        type="button"
        className={btn}
        style={{ color: liked === 'up' ? '#D4AF37' : muted }}
        aria-label="Gostei"
        onClick={() => setLiked((v) => (v === 'up' ? null : 'up'))}
      >
        <ThumbsUp size={14} fill={liked === 'up' ? 'currentColor' : 'none'} />
      </button>
      <button
        type="button"
        className={btn}
        style={{ color: liked === 'down' ? '#D4AF37' : muted }}
        aria-label="Não gostei"
        onClick={() => setLiked((v) => (v === 'down' ? null : 'down'))}
      >
        <ThumbsDown size={14} fill={liked === 'down' ? 'currentColor' : 'none'} />
      </button>
      <button
        type="button"
        className={btn}
        style={{ color: muted }}
        aria-label="Compartilhar"
        onClick={() => void compartilhar()}
      >
        <Share2 size={14} />
      </button>
      <button
        type="button"
        className={btn}
        style={{ color: muted }}
        aria-label="Mais opções"
        onClick={() => void copiar()}
      >
        <MoreHorizontal size={14} />
      </button>
    </div>
  )
}
