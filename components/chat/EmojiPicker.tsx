'use client'

import { useEffect, useRef } from 'react'

const EMOJIS = [
  '😀', '😁', '😂', '🤣', '😃', '😄', '😅', '😆',
  '😉', '😊', '😋', '😎', '😍', '😘', '🥰', '😗',
  '😙', '😚', '🙂', '🤗', '🤩', '🤔', '🤨', '😐',
  '😑', '😶', '🙄', '😏', '😣', '😥', '😮', '🤐',
  '😯', '😪', '😫', '🥱', '😴', '😌', '😛', '😜',
  '😝', '🤤', '😒', '😓', '😔', '😕', '🙃', '🤑',
  '😲', '☹️', '🙁', '😖', '😞', '😟', '😤', '😢',
  '😭', '😦', '😧', '😨', '😩', '🤯', '😬', '😰',
  '😱', '🥵', '🥶', '😳', '🤪', '😵', '😡', '😠',
  '🤬', '😷', '🤒', '🤕', '🤢', '🤮', '🥴', '😇',
  '🥳', '🥺', '🤠', '🤡', '🤥', '🤫', '🤭', '🧐',
  '🤓', '😈', '👿', '👹', '👺', '💀', '👻', '👽',
  '🤖', '💩', '😺', '😸', '😹', '😻', '😼', '😽',
  '🙀', '😿', '😾', '👋', '🤚', '🖐️', '✋', '🖖',
  '👌', '🤌', '🤏', '✌️', '🤞', '🤟', '🤘', '🤙',
  '👈', '👉', '👆', '👇', '☝️', '👍', '👎', '✊',
  '👊', '🤛', '🤜', '👏', '🙌', '👐', '🤲', '🤝',
  '🙏', '💪', '🦾', '🦵', '🦶', '👂', '👃', '🧠',
  '👀', '👁️', '👅', '👄', '💋', '💘', '💝', '💖',
  '💗', '💓', '💞', '💕', '💟', '❣️', '💔', '❤️',
  '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎',
  '💯', '💢', '💥', '💫', '💦', '💨', '🕳️', '💣',
  '💬', '👁️‍🗨️', '🗨️', '🗯️', '💭', '💤', '🎉', '🎊',
  '🎈', '🎁', '🏆', '🥇', '🥈', '🥉', '⚽', '🏀',
  '🔥', '⭐', '🌟', '✨', '⚡', '☀️', '🌙', '🌈',
  '☕', '🍺', '🍻', '🥂', '🍷', '🍕', '🍔', '🍟',
  '✅', '❌', '⚠️', '❓', '❗', '💡', '📌', '📎',
  '📁', '📂', '📝', '✏️', '📄', '📋', '📊', '📈',
  '⏰', '📅', '🗓️', '📍', '🏠', '🏢', '⚖️', '📜',
]

type Props = {
  open: boolean
  onClose: () => void
  onPick: (emoji: string) => void
  isLight: boolean
  border: string
  surface: string
  text: string
}

export function EmojiPicker({
  open,
  onClose,
  onPick,
  isLight,
  border,
  surface,
  text,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      const el = rootRef.current
      if (!el) return
      if (e.target instanceof Node && !el.contains(e.target)) onClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label="Seletor de emoji"
      className="absolute bottom-full left-0 mb-2 z-40 w-[min(100vw-2rem,320px)] rounded-2xl shadow-xl overflow-hidden"
      style={{
        background: surface,
        border: `1px solid ${border}`,
        boxShadow: isLight
          ? '0 12px 40px rgba(0,0,0,0.12)'
          : '0 12px 40px rgba(0,0,0,0.45)',
      }}
    >
      <div
        className="px-3 py-2 text-[11px] font-medium border-b"
        style={{ color: text, borderColor: border, opacity: 0.7 }}
      >
        Emojis
      </div>
      <div
        className="grid grid-cols-8 gap-0.5 p-2 max-h-[220px] overflow-y-auto overscroll-contain"
        style={{ color: text }}
      >
        {EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            className="h-9 w-9 rounded-lg text-lg leading-none flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            onClick={() => onPick(emoji)}
            aria-label={`Inserir ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  )
}
