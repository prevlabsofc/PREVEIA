import { GRUPOS_AGENTES } from '@/lib/agentes/catalogo'

/** Tipos de peça listados no catálogo ativo de agentes (nomes de produto, sem teses). */
export function nomesPecasCatalogo(): string[] {
  return GRUPOS_AGENTES.flatMap((grupo) => grupo.agentes.map((agente) => agente.nome))
}

export function pecasPorGrupo(): { grupo: string; pecas: string[] }[] {
  return GRUPOS_AGENTES.map((grupo) => ({
    grupo: grupo.label,
    pecas: grupo.agentes.map((agente) => agente.nome),
  }))
}
