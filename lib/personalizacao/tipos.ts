export type PersonalizacaoEscopo = 'office' | 'user'

export type PersonalizacaoRow = {
  id: string
  escopo: PersonalizacaoEscopo
  office_id: string | null
  user_id: string | null
  chave: string
  ativo: boolean
  created_at: string
  updated_at: string
}

/** Mapa chave → ativo (ausente = ligado por padrão). */
export type FuncoesAtivasMap = Record<string, boolean>

export type GetFuncoesAtivasResult = {
  officeId: string | null
  userId: string
  office: FuncoesAtivasMap
  user: FuncoesAtivasMap
  /** Efetivo: office desligado → false; senão user pode esconder. */
  efetivo: FuncoesAtivasMap
}

export const EVENTO_OFFICE_UPDATED = 'marple:office-updated' as const
export const EVENTO_PERSONALIZACAO = 'marple:personalizacao-atualizada' as const
