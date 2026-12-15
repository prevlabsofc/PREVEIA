import { encontrarAgenteNoCatalogo } from '@/lib/agentes/catalogo'

export function tituloPadraoRascunhoPeca(
  tipoPeca: string,
  nomeCliente: string | null,
): string {
  const rotulo =
    encontrarAgenteNoCatalogo(tipoPeca)?.agente.nome ||
    tipoPeca.replace(/-/g, ' ')
  const cli = (nomeCliente || '').trim()
  if (cli) return `${rotulo} — ${cli}`
  return rotulo
}