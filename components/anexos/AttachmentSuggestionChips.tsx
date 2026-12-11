'use client'

/**
 * Chips de sugestão logo acima do campo de mensagem, após anexar.
 * Rolagem horizontal no celular. Somem quando o advogado digita outra coisa.
 */

import { useEffect, useMemo, useState } from 'react'
import {
  montarChipsSugestaoAnexos,
  peekTextoAnexoCliente,
  type ChipSugestaoAnexo,
} from '@/lib/anexos/sugestoes-anexo'
import type { PendingAttachment } from '@/lib/anexos/types'

type Props = {
  items: PendingAttachment[]
  /** Texto atual do input — se o usuário digitar algo diferente dos chips, some. */
  inputValue?: string
  onSelect: (prompt: string, chip: ChipSugestaoAnexo) => void
  isLight?: boolean
  /** true quando o usuário já digitou algo próprio (força sumir). */
  hideOnTyping?: boolean
}

export function AttachmentSuggestionChips({
  items,
  inputValue = '',
  onSelect,
  isLight,
  hideOnTyping = true,
}: Props) {
  const [textos, setTextos] = useState<Record<string, string>>({})
  const [promptAtivo, setPromptAtivo] = useState<string | null>(null)

  const ready = items.filter((a) => a.status === 'done' || a.status === 'pending')

  useEffect(() => {
    let cancelled = false
    async function run() {
      const next: Record<string, string> = {}
      for (const a of ready) {
        if (textos[a.localId]) {
          next[a.localId] = textos[a.localId]
          continue
        }
        try {
          next[a.localId] = await peekTextoAnexoCliente(a.file)
        } catch {
          next[a.localId] = a.name
        }
      }
      if (!cancelled) setTextos((prev) => ({ ...prev, ...next }))
    }
    if (ready.length) void run()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready.map((a) => a.localId).join('|')])

  const chips = useMemo(() => {
    return montarChipsSugestaoAnexos(
      ready.map((a) => ({
        kind: a.kind,
        name: a.name,
        texto: textos[a.localId] || a.name,
      })),
    )
  }, [ready, textos])

  const digitouOutraCoisa =
    hideOnTyping &&
    inputValue.trim().length > 0 &&
    promptAtivo !== null &&
    inputValue.trim() !== promptAtivo

  const digitouLivre =
    hideOnTyping &&
    inputValue.trim().length > 0 &&
    promptAtivo === null &&
    !chips.some((c) => c.prompt === inputValue.trim())

  if (!ready.length || !chips.length || digitouOutraCoisa || digitouLivre) return null

  const border = isLight ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.12)'
  const bg = isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)'
  const text = isLight ? '#1E1E1E' : '#ddd'

  return (
    <div
      className="flex gap-2 mb-2 overflow-x-auto pb-1 -mx-1 px-1"
      style={{ WebkitOverflowScrolling: 'touch', scrollbarWidth: 'thin' }}
      role="list"
      aria-label="Sugestões para o anexo"
    >
      {chips.map((chip) => (
        <button
          key={chip.id}
          type="button"
          role="listitem"
          onClick={() => {
            setPromptAtivo(chip.prompt)
            onSelect(chip.prompt, chip)
          }}
          className="flex-shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap transition-opacity hover:opacity-90"
          style={{
            background: bg,
            border: `1px solid ${border}`,
            color: text,
          }}
        >
          {chip.label}
        </button>
      ))}
    </div>
  )
}
