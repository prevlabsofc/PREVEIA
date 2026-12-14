/**
 * Labels de plano para UI admin (não altera preços — só nomes exibidos).
 */

import { LIMITES_POR_PLANO, normalizarPlano, type PlanoLimiteId } from '@/lib/planos/limites'

export const PLANOS_ADMIN_LABELS: {
  plano: PlanoLimiteId
  label: string
  preco: number
  cor: string
}[] = [
  {
    plano: 'trial',
    label: 'Teste — 7 dias',
    preco: LIMITES_POR_PLANO.trial.precoMensalBrl,
    cor: '#EAB308',
  },
  {
    plano: 'starter',
    label: 'Autônomo',
    preco: LIMITES_POR_PLANO.starter.precoMensalBrl,
    cor: '#888',
  },
  {
    plano: 'plus',
    label: 'Pequeno',
    preco: LIMITES_POR_PLANO.plus.precoMensalBrl,
    cor: '#B8860B',
  },
  {
    plano: 'premium',
    label: 'Médio',
    preco: LIMITES_POR_PLANO.premium.precoMensalBrl,
    cor: '#D4AF37',
  },
  {
    plano: 'enterprise',
    label: 'Enterprise',
    preco: LIMITES_POR_PLANO.enterprise.precoMensalBrl,
    cor: '#9E9E9E',
  },
]

/** Planos pagos (Assinaturas / Financeiro). */
export const PLANOS_ADMIN_PAGOS = PLANOS_ADMIN_LABELS.filter((p) => p.plano !== 'trial')

export function labelPlanoAdmin(plan: string | null | undefined): string {
  if (plan == null || String(plan).trim() === '') return '—'
  const raw = String(plan).trim()
  // Já é label amigável (ex.: planNome da API)
  const byLabel = PLANOS_ADMIN_LABELS.find(
    (p) => p.label.toLowerCase() === raw.toLowerCase() || p.plano === raw.toLowerCase(),
  )
  if (byLabel) return byLabel.label
  if (/^teste/i.test(raw)) return 'Teste — 7 dias'
  const id = normalizarPlano(raw, { silencioso: true })
  const row = PLANOS_ADMIN_LABELS.find((p) => p.plano === id)
  if (row) return row.label
  return raw
}

export function precoPlanoAdmin(plan: string | null | undefined): number {
  if (plan == null || String(plan).trim() === '') return 0
  const id = normalizarPlano(plan, { silencioso: true })
  return LIMITES_POR_PLANO[id].precoMensalBrl
}
