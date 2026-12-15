/**
 * @deprecated Preferir LimitePlanoModal / useLimitePlanoModal do provider.
 * Reexporta o modal unificado para não quebrar imports legados.
 */

'use client'

export {
  LimitePlanoModal as LimiteChatModal,
  useLimitePlanoModalLocal as useLimiteChatModal,
  type LimitePlanoPayload as LimiteChatPayload,
} from '@/components/planos/LimitePlanoModal'
