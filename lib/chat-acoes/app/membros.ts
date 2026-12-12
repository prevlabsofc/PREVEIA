import 'server-only'

/**
 * Resolução de membros da equipe para ações do chat (tarefas/prazos).
 */

import { carregarMembrosEscritorio, type MembroEquipe } from '@/lib/equipe'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'

export async function listarMembrosAcao(
  supabase: ChatAcoesSupabase,
  userId: string,
  officeId: string | null,
): Promise<MembroEquipe[]> {
  return carregarMembrosEscritorio(
    supabase,
    userId,
    officeId ? [officeId] : null,
  )
}

/** Resolve responsável por id ou nome parcial entre os membros. */
export function resolverMembro(
  membros: MembroEquipe[],
  opts: { id?: string | null; nome?: string | null },
):
  | { ok: true; membro: MembroEquipe }
  | { ok: false; ambigua: MembroEquipe[]; mensagem: string } {
  const id = opts.id?.trim() || null
  if (id) {
    const hit = membros.find((m) => m.id === id)
    if (hit) return { ok: true, membro: hit }
    return {
      ok: false,
      ambigua: [],
      mensagem: 'Responsável não encontrado na equipe.',
    }
  }

  const nome = opts.nome?.trim().toLowerCase() || null
  if (!nome) {
    return {
      ok: false,
      ambigua: [],
      mensagem: 'Informe o responsável (id ou nome).',
    }
  }

  const hits = membros.filter((m) => {
    const n = (m.display_name || m.name || '').toLowerCase()
    const email = (m.email || '').toLowerCase()
    return n.includes(nome) || email.includes(nome)
  })

  if (hits.length === 1) return { ok: true, membro: hits[0]! }
  if (hits.length === 0) {
    return {
      ok: false,
      ambigua: [],
      mensagem: `Nenhum membro encontrado com “${opts.nome}”.`,
    }
  }

  return {
    ok: false,
    ambigua: hits.slice(0, 8),
    mensagem: `Encontrei mais de um membro com “${opts.nome}”. Qual deles?`,
  }
}

export function rotuloMembro(m: MembroEquipe): string {
  return (m.display_name || m.name || m.email || m.id).trim()
}
