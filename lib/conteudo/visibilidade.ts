/**
 * Helpers de visibilidade de conteúdo (público / liberado / pessoas).
 * A fonte de verdade é RLS + funções SQL; estes helpers espelham a regra no app.
 */

import type { PlanoLimiteId } from '@/lib/planos/limites'
import { normalizarPlano } from '@/lib/planos/limites'
import type { VisibilidadeConteudo } from '@/lib/conteudo/tipos'

export type ContextoVisibilidadeUsuario = {
  userId: string
  officeId: string | null
  planId: PlanoLimiteId
  isSuperAdmin: boolean
  /** IDs de recursos com compra registrada. */
  comprasIds?: Set<string>
  /** IDs de recursos com acesso pessoal/office. */
  acessosIds?: Set<string>
}

export function normalizarVisibilidade(
  raw: Partial<VisibilidadeConteudo> | null | undefined,
): VisibilidadeConteudo {
  const planos = Array.isArray(raw?.planos_liberados)
    ? raw!.planos_liberados
        .map((p) => String(p || '').trim().toLowerCase())
        .filter(Boolean)
    : []
  return {
    vis_publico: raw?.vis_publico === true,
    vis_liberado: raw?.vis_liberado === true,
    vis_pessoas: raw?.vis_pessoas === true,
    planos_liberados: planos,
  }
}

export function temAlgumModoVisibilidade(v: VisibilidadeConteudo): boolean {
  return v.vis_publico || v.vis_liberado || v.vis_pessoas
}

/**
 * Espelho da função SQL `conteudo_pode_ver` (sem checar publicado — caller decide).
 */
export function usuarioPodeVerConteudo(
  v: VisibilidadeConteudo,
  ctx: ContextoVisibilidadeUsuario,
  recursoId: string,
): boolean {
  if (ctx.isSuperAdmin) return true
  if (!temAlgumModoVisibilidade(v)) return false

  if (v.vis_publico) return true

  if (v.vis_liberado) {
    const plan = normalizarPlano(ctx.planId)
    if (v.planos_liberados.some((p) => normalizarPlano(p) === plan)) {
      return true
    }
    if (ctx.comprasIds?.has(recursoId)) return true
  }

  if (v.vis_pessoas && ctx.acessosIds?.has(recursoId)) {
    return true
  }

  return false
}

export function resumoVisibilidade(v: VisibilidadeConteudo): string {
  const partes: string[] = []
  if (v.vis_publico) partes.push('Público')
  if (v.vis_liberado) {
    const planos =
      v.planos_liberados.length > 0
        ? ` (${v.planos_liberados.join(', ')})`
        : ' (compras)'
    partes.push(`Liberado${planos}`)
  }
  if (v.vis_pessoas) partes.push('Pessoas específicas')
  return partes.length ? partes.join(' · ') : 'Restrito (admin)'
}

export function parsePlanosBody(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((p) => String(p || '').trim().toLowerCase())
    .filter(Boolean)
}

export function parseAcessosBody(
  raw: unknown,
): { lawyer_id?: string; office_id?: string }[] {
  if (!Array.isArray(raw)) return []
  const out: { lawyer_id?: string; office_id?: string }[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const lawyer_id = row.lawyer_id ? String(row.lawyer_id) : undefined
    const office_id = row.office_id ? String(row.office_id) : undefined
    if (!lawyer_id && !office_id) continue
    out.push({ lawyer_id, office_id })
  }
  return out
}
