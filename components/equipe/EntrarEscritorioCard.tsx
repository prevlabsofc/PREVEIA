'use client'

import { EntrarEmEquipePanel } from '@/components/equipe/EntrarEmEquipePanel'
import { parseInviteInput } from '@/components/equipe/parse-invite-input'

interface Props {
  isLight: boolean
}

/** @deprecated use parseInviteInput */
export function parseInviteLink(raw: string) {
  return parseInviteInput(raw)
}

/**
 * Card para quem ainda não está em um escritório (ou quer entrar em outro).
 * Inclui colar link/código + convites por e-mail pendentes.
 */
export function EntrarEscritorioCard({ isLight }: Props) {
  return (
    <EntrarEmEquipePanel
      isLight={isLight}
      title="Entrar em um escritório"
    />
  )
}
