'use client'

import { AdvogadoDadosResumo } from '@/components/institucional/AdvogadoDadosResumo'

type Props = {
  me: Record<string, unknown>
  form: Record<string, unknown>
  isLight: boolean
}

/** Etapa Advogado no Institucional: resumo canônico com link para Configurações → Meus dados. */
export function AdvogadoTab({ me, form, isLight }: Props) {
  return <AdvogadoDadosResumo me={me} form={form} isLight={isLight} />
}