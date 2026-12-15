'use client'

/**
 * Opção de posição da folha de rosto (formulário + documentos + chat).
 * Valores: capa | separada. Padrão: separada.
 * Controle segmentado grande (spec Parte C).
 */

import { FolhaRostoPosicaoControle } from '@/components/peticao/FolhaRostoPosicaoControle'
import {
  POSICAO_FOLHA_PADRAO,
  type PosicaoFolhaRosto,
  normalizarPosicaoFolha,
} from '@/lib/folha-rosto/posicao'

type Props = {
  value?: string | null
  onChange: (posicao: PosicaoFolhaRosto) => void
  disabled?: boolean
  compact?: boolean
}

export function CampoPosicaoFolhaRosto({
  value,
  onChange,
  disabled,
  compact,
}: Props) {
  const atual = normalizarPosicaoFolha(value || POSICAO_FOLHA_PADRAO)

  return (
    <div
      style={{
        opacity: disabled ? 0.55 : 1,
        pointerEvents: disabled ? 'none' : undefined,
        width: '100%',
      }}
      aria-disabled={disabled || undefined}
    >
      <FolhaRostoPosicaoControle
        value={atual}
        onChange={onChange}
        compact={compact}
      />
    </div>
  )
}
