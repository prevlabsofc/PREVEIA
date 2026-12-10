/**
 * Tipos de mensagem do chat IA Geral (texto + form_step de petição).
 * Persistidos em ia_conversations.messages (jsonb) — sem migration.
 */

import type { PeticaoFormStepData } from '@/lib/agentes/peticao-chat-fluxo'

export type IaMessage = {
  role: 'user' | 'assistant'
  content: string
  /** Ausente ou 'text' = bolha normal; 'form_step' = caixinha interativa. */
  type?: 'text' | 'form_step'
  formStep?: PeticaoFormStepData
}

export function isFormStepMessage(m: IaMessage): m is IaMessage & { formStep: PeticaoFormStepData } {
  return m.type === 'form_step' && !!m.formStep
}

/** Conteúdo textual seguro para enviar à API de consultoria (ignora form_steps). */
export function messagesParaConsultora(msgs: IaMessage[]): { role: 'user' | 'assistant'; content: string }[] {
  return msgs
    .filter(m => m.role === 'user' || (m.role === 'assistant' && m.type !== 'form_step'))
    .filter(m => (m.content || '').trim().length > 0)
    .map(m => ({ role: m.role, content: m.content }))
}
