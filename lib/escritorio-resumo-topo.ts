/**
 * Texto de resumo do escritório no topo da sidebar / header.
 */

import { logoEscritorioUsuario } from '@/lib/escritorio'

export type EscritorioResumoTopo = {
  nome: string
  linha: string
  logoUrl: string
  /** true se a logo exibida é do cliente (escritório ou advogado), não a Marple */
  logoCliente: boolean
  inicial: string
}

export function montarLinhaResumoEscritorio(opts: {
  descricaoCurta?: string | null
  cidade?: string | null
  uf?: string | null
  membrosCount?: number | null
  parentNome?: string | null
  isFilial?: boolean
}): string {
  const curta = String(opts.descricaoCurta || '').trim().slice(0, 60)
  if (curta) return curta

  const partes: string[] = []
  if (opts.isFilial && opts.parentNome) {
    partes.push(`Filial de ${opts.parentNome}`)
  }
  const cidadeUf = [opts.cidade, opts.uf].filter(Boolean).join('/')
  if (cidadeUf) partes.push(cidadeUf)
  if (typeof opts.membrosCount === 'number' && opts.membrosCount > 0) {
    partes.push(
      `${opts.membrosCount} membro${opts.membrosCount === 1 ? '' : 's'}`,
    )
  }
  return partes.join(' · ')
}

export function resolverLogoMarca(opts: {
  officeLogoUrl?: string | null
  lawyerLogoUrl?: string | null
}): { url: string; logoCliente: boolean } {
  const office = logoEscritorioUsuario(opts.officeLogoUrl)
  if (office) return { url: office, logoCliente: true }
  const lawyer = logoEscritorioUsuario(opts.lawyerLogoUrl)
  if (lawyer) return { url: lawyer, logoCliente: true }
  return { url: '/logo.png', logoCliente: false }
}

export function inicialEscritorio(nome: string | null | undefined): string {
  const n = String(nome || '').trim()
  if (!n) return 'M'
  const palavras = n.split(/\s+/).filter(Boolean)
  if (palavras.length >= 2) {
    return `${palavras[0]![0] || ''}${palavras[1]![0] || ''}`.toUpperCase()
  }
  return n.slice(0, 2).toUpperCase()
}
