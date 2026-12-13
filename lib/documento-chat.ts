/**
 * Helpers do fluxo "documentos no chat" (cartão + painel lateral).
 */

import { encontrarAgenteNoCatalogo } from '@/lib/agentes/catalogo'
import {
  labelGravidade,
  type PontoAtencaoRevisao,
  type RevisaoStatus,
} from '@/lib/documento-revisao'

/** Marcadores que a IA (ou o app) pode usar para citar trecho curto. */
export const DOC_CITE_OPEN = '[[doc-cite:'
export const DOC_CITE_CLOSE = ']]'
export const DOC_CITE_END = '[[/doc-cite]]'

const RE_DOC_CITE =
  /\[\[doc-cite:([a-f0-9-]{8,})(?:\|([^\]]*))?\]\]([\s\S]*?)\[\[\/doc-cite\]\]/gi

export type DocCiteMatch = {
  documentId: string
  label?: string
  trecho: string
  index: number
  length: number
}

export function limparMetaDocumento(texto: string): string {
  return (texto || '')
    .replace(/\n\[DOCUMENT_ID\]\s*[^\n]+/g, '')
    .replace(/<<<\s*META\s*>>>[\s\S]*?<<<\s*END_META\s*>>>/gi, '')
    .replace(/<<<\s*SM_RURAL_V2\s*>>>/gi, '')
    .replace(/^\s*tipo_acao\s*:\s*.+$/gim, '')
    .replace(/^\s*juizo_digital\s*:\s*.+$/gim, '')
    .replace(/<<<[^>]*>>>/g, '')
    .trim()
}

/** Primeiras ~5 linhas não vazias para prévia no cartão. */
export function previasLinhasDocumento(texto: string, maxLinhas = 5): string[] {
  const limpo = limparMetaDocumento(texto)
  if (!limpo) return []
  return limpo
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, maxLinhas)
}

export function rotuloTipoDocumentoChat(
  agentType?: string | null,
  fallback = 'Documento',
): string {
  const key = String(agentType || '').trim()
  if (!key) return fallback
  const found = encontrarAgenteNoCatalogo(key)
  if (found) return found.agente.nome
  const map: Record<string, string> = {
    contrato: 'Contrato',
    procuracao: 'Procuração',
    modelo_pronto: 'Modelo pronto',
    'contrato-honorarios': 'Contrato de Honorários',
    procuração: 'Procuração',
    analise: 'Análise',
    analise_previdenciaria: 'Análise previdenciária',
    modelo: 'Modelo',
    peticao: 'Petição',
  }
  const lower = key.toLowerCase()
  if (map[lower]) return map[lower]
  if (lower.includes('contrato')) return 'Contrato'
  if (lower.includes('procur')) return 'Procuração'
  if (lower.includes('analis')) return 'Análise'
  if (lower.includes('modelo')) return 'Modelo'
  return key.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export function labelRevisaoStatusChat(status: RevisaoStatus | null | undefined): {
  label: string
  tom: 'ok' | 'andamento' | 'erro' | 'neutro'
} {
  switch (status) {
    case 'revisado':
      return { label: 'Revisão concluída', tom: 'ok' }
    case 'em_revisao':
      return { label: 'Em revisão', tom: 'andamento' }
    case 'pendente':
      return { label: 'Revisão pendente', tom: 'andamento' }
    case 'erro':
      return { label: 'Erro na revisão', tom: 'erro' }
    default:
      return { label: 'Sem status de revisão', tom: 'neutro' }
  }
}

export function resumoPontosAtencao(
  pontos: PontoAtencaoRevisao[],
  max = 3,
): string[] {
  return pontos.slice(0, max).map((p) => {
    const g = labelGravidade(p.gravidade)
    return `${g}: ${p.problema}`
  })
}

export function encontrarCitesNoTexto(content: string): DocCiteMatch[] {
  const out: DocCiteMatch[] = []
  RE_DOC_CITE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = RE_DOC_CITE.exec(content)) != null) {
    out.push({
      documentId: m[1],
      label: m[2]?.trim() || undefined,
      trecho: (m[3] || '').trim(),
      index: m.index,
      length: m[0].length,
    })
  }
  return out
}

/** Monta marcador de citação para a IA / backend. */
export function montarMarcadorCite(
  documentId: string,
  trecho: string,
  label?: string,
): string {
  const head = label
    ? `${DOC_CITE_OPEN}${documentId}|${label}${DOC_CITE_CLOSE}`
    : `${DOC_CITE_OPEN}${documentId}${DOC_CITE_CLOSE}`
  return `${head}${trecho}${DOC_CITE_END}`
}

/**
 * Heurística: texto longo demais para bolha de chat (provável dump de peça).
 * Usado para não despejar petição inteira em Markdown.
 */
export function pareceDocumentoCorrido(texto: string): boolean {
  const t = limparMetaDocumento(texto)
  if (t.length < 1200) return false
  const linhas = t.split(/\r?\n/).filter((l) => l.trim()).length
  return linhas >= 18 || t.length >= 2500
}
