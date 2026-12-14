'use client'

import { useState } from 'react'

const LINHAS_RECOLHIDAS = 20
/** ~20 linhas × ~40 chars — evita balão gigante sem depender só de \n. */
const CHARS_RECOLHIDOS = 800

type Props = {
  text: string
  isLight?: boolean
}

/**
 * Texto do balão do usuário: se passar de ~20 linhas, começa recolhido
 * com Ver mais / Ver menos (sem max-height permanente no balão).
 */
export function MensagemUsuarioTexto({ text, isLight = false }: Props) {
  const [expanded, setExpanded] = useState(false)
  const linhas = text.split('\n').length
  const precisaRecolher = linhas > LINHAS_RECOLHIDAS || text.length > CHARS_RECOLHIDOS

  return (
    <div className="min-w-0">
      <div
        className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
        style={
          precisaRecolher && !expanded
            ? {
                // 20 × line-height ~1.625 do text-sm — só no estado recolhido
                maxHeight: `${LINHAS_RECOLHIDAS * 1.625}em`,
                overflow: 'hidden',
              }
            : undefined
        }
      >
        {text}
      </div>
      {precisaRecolher ? (
        <button
          type="button"
          className="mt-2 text-[11px] font-semibold hover:underline"
          style={{ color: isLight ? '#8A6A10' : '#D4AF37' }}
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          {expanded ? 'Ver menos' : 'Ver mais'}
        </button>
      ) : null}
    </div>
  )
}
