'use client'

import Link from 'next/link'
import {
  HREF_COMPRAR_ESPACO,
  HREF_GERENCIAR_ARMAZENAMENTO,
  MSG_ESPACO_CHEIO,
  type NivelAvisoEspaco,
} from '@/lib/armazenamento/tipos'
import { formatarBytes } from '@/lib/armazenamento/format'

type Props = {
  nivel: NivelAvisoEspaco
  usado: number
  limite: number
  isLight?: boolean
  /** Se true, mostra bloco de bloqueio com CTAs. */
  bloqueio?: boolean
}

/** Aviso discreto (80%/95%) ou bloqueio (100%). */
export function AvisoEspaco({
  nivel,
  usado,
  limite,
  isLight = false,
  bloqueio,
}: Props) {
  if (nivel === 'ok' && !bloqueio) return null

  const muted = isLight ? '#5E5E5E' : '#aaa'
  const bg =
    nivel === 'cheio' || bloqueio
      ? isLight
        ? 'rgba(185,28,28,0.08)'
        : 'rgba(185,28,28,0.15)'
      : isLight
        ? 'rgba(212,175,55,0.1)'
        : 'rgba(212,175,55,0.12)'
  const border =
    nivel === 'cheio' || bloqueio
      ? '1px solid rgba(185,28,28,0.35)'
      : '1px solid rgba(212,175,55,0.35)'

  const texto =
    nivel === 'cheio' || bloqueio
      ? MSG_ESPACO_CHEIO
      : nivel === 'aviso95'
        ? `Espaço quase cheio (${formatarBytes(usado)} de ${formatarBytes(limite)}).`
        : `Você já usou cerca de 80% do espaço (${formatarBytes(usado)} de ${formatarBytes(limite)}).`

  return (
    <div
      role="status"
      className="rounded-xl px-4 py-3 text-sm"
      style={{ background: bg, border, color: muted }}
    >
      <p className="m-0" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
        {texto}
      </p>
      {(nivel === 'cheio' || bloqueio) && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Link
            href={HREF_GERENCIAR_ARMAZENAMENTO}
            className="inline-flex items-center rounded-lg px-3 py-1.5 text-xs font-medium"
            style={{
              background: 'rgba(212,175,55,0.2)',
              color: '#D4AF37',
              border: '1px solid rgba(212,175,55,0.45)',
            }}
          >
            Gerenciar armazenamento
          </Link>
          <Link
            href={HREF_COMPRAR_ESPACO}
            className="inline-flex items-center rounded-lg px-3 py-1.5 text-xs font-medium"
            style={{
              background: isLight ? '#1E1E1E' : '#D4AF37',
              color: isLight ? '#fff' : '#1E1E1E',
            }}
          >
            Comprar mais espaço
          </Link>
        </div>
      )}
    </div>
  )
}
