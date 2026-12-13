/**
 * Contratos de edição por parágrafo (feature 8 — prévia ao vivo).
 * A IA devolve ops atômicas; a UI aplica no stream; o .docx final
 * recebe as MESMAS ops no servidor (não a partir da prévia HTML).
 */

import { temCitacaoJuridica } from '@/lib/detectar-citacoes'

export type ParagrafoOpTipo = 'replace' | 'insert_after' | 'remove'

export type ParagrafoOp = {
  op: ParagrafoOpTipo
  /** Id estável do parágrafo-alvo (ex.: p0, p12). */
  id: string
  /** Texto novo (obrigatório em replace / insert_after). */
  texto?: string
  /** Rótulo curto para a barra de aceite. */
  titulo?: string
  /**
   * true se o parágrafo original tem imagem/forma/tabela —
   * UI deve pedir confirmação de formatação.
   */
  riscoFormatacao?: boolean
  /**
   * true se a mudança mexe em citação/cláusula jurídica —
   * reutiliza o fluxo de confirmação (item 6 / base jurídica).
   */
  clausulaJuridica?: boolean
}

export type ParagrafoDoc = {
  id: string
  texto: string
  /** Heurística: conteúdo que pode perder formatação se reescrito. */
  complexo?: boolean
}

export type StatusOpLocal =
  | 'streaming'
  | 'pendente'
  | 'aceita'
  | 'recusada'
  | 'aguardando_formatacao'
  | 'aguardando_clausula'

export type OpAplicadaLocal = ParagrafoOp & {
  /** Id único da proposta nesta sessão de edição. */
  opId: string
  status: StatusOpLocal
  textoAntes?: string
  /** Índice no array após aplicação (para scroll). */
  indiceDestino?: number
}

export type EdicaoStreamEvt =
  | { type: 'paragrafos'; paragrafos: ParagrafoDoc[] }
  | { type: 'op'; op: ParagrafoOp; index: number }
  | { type: 'mensagem'; text: string }
  | {
      type: 'confirmacao_necessaria'
      kind: 'formatacao' | 'clausula'
      opId: string
      paragrafoId: string
      mensagem: string
    }
  | { type: 'done'; resumo?: string }
  | { type: 'error'; message: string }
  | { type: 'cota'; usada: true }

const RE_COMPLEXO =
  /<<<\s*(?:TABLE|IMG|SHAPE|DRAWING|OLE)|\[imagem\]|\[tabela\]|<w:tbl\b|<w:drawing\b|<w:pict\b/i

/** Divide texto plano / petição em parágrafos com ids estáveis p0..pn. */
export function textoParaParagrafos(texto: string): ParagrafoDoc[] {
  const raw = (texto || '').replace(/\r\n/g, '\n')
  if (!raw.trim()) return [{ id: 'p0', texto: '' }]

  const partes = raw.split(/\n/)
  // Agrupa linhas vazias como parágrafos vazios explícitos só se necessárias
  const out: ParagrafoDoc[] = []
  for (let i = 0; i < partes.length; i++) {
    const linha = partes[i] ?? ''
    out.push({
      id: `p${out.length}`,
      texto: linha,
      complexo: RE_COMPLEXO.test(linha),
    })
  }
  if (!out.length) out.push({ id: 'p0', texto: '' })
  return out
}

export function paragrafosParaTexto(paragrafos: ParagrafoDoc[]): string {
  return paragrafos.map((p) => p.texto).join('\n')
}

/** Enriquece a op com flags de risco a partir do parágrafo-alvo. */
export function anotarRiscosOp(
  op: ParagrafoOp,
  paragrafos: ParagrafoDoc[],
): ParagrafoOp {
  const alvo = paragrafos.find((p) => p.id === op.id)
  const textoNovo = op.texto || ''
  const riscoFormatacao =
    op.riscoFormatacao === true || Boolean(alvo?.complexo)
  const clausulaJuridica =
    op.clausulaJuridica === true ||
    temCitacaoJuridica(alvo?.texto || '') ||
    temCitacaoJuridica(textoNovo)
  return {
    ...op,
    riscoFormatacao,
    clausulaJuridica,
  }
}

/**
 * Aplica uma op no array de parágrafos (imutável).
 * Usado na prévia ao vivo — NÃO gera o .docx final.
 */
export function aplicarOpEmParagrafos(
  paragrafos: ParagrafoDoc[],
  op: ParagrafoOp,
): { paragrafos: ParagrafoDoc[]; indiceDestino: number; textoAntes?: string } {
  const idx = paragrafos.findIndex((p) => p.id === op.id)
  if (idx < 0) {
    return { paragrafos, indiceDestino: -1 }
  }

  if (op.op === 'replace') {
    const antes = paragrafos[idx]!.texto
    const next = paragrafos.map((p, i) =>
      i === idx
        ? { ...p, texto: op.texto ?? '', complexo: p.complexo }
        : p,
    )
    return { paragrafos: next, indiceDestino: idx, textoAntes: antes }
  }

  if (op.op === 'remove') {
    const antes = paragrafos[idx]!.texto
    const next = paragrafos.filter((_, i) => i !== idx)
    return {
      paragrafos: next.length ? next : [{ id: 'p0', texto: '' }],
      indiceDestino: Math.min(idx, Math.max(0, next.length - 1)),
      textoAntes: antes,
    }
  }

  // insert_after
  const novoId = novoIdParagrafo(paragrafos)
  const inserido: ParagrafoDoc = {
    id: novoId,
    texto: op.texto ?? '',
  }
  const next = [
    ...paragrafos.slice(0, idx + 1),
    inserido,
    ...paragrafos.slice(idx + 1),
  ]
  return { paragrafos: next, indiceDestino: idx + 1 }
}

function novoIdParagrafo(paragrafos: ParagrafoDoc[]): string {
  let max = -1
  for (const p of paragrafos) {
    const m = /^p(\d+)$/.exec(p.id)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return `p${max + 1}`
}

/** Reverte ops aceitas/pendentes na ordem inversa (desfazer tudo). */
export function desfazerOpsEmParagrafos(
  paragrafosBase: ParagrafoDoc[],
  _ops: OpAplicadaLocal[],
): ParagrafoDoc[] {
  // Snapshot base é a fonte da verdade para "Desfazer tudo"
  return paragrafosBase.map((p) => ({ ...p }))
}

/** Valida e normaliza ops vindas da IA. */
export function normalizarOpsDaIa(
  raw: unknown,
  paragrafos: ParagrafoDoc[],
): ParagrafoOp[] {
  if (!Array.isArray(raw)) return []
  const ids = new Set(paragrafos.map((p) => p.id))
  const out: ParagrafoOp[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const o = item as Record<string, unknown>
    const tipo = String(o.op || o.tipo || '').toLowerCase()
    if (tipo !== 'replace' && tipo !== 'insert_after' && tipo !== 'remove') {
      continue
    }
    const id = String(o.id || o.paragrafo_id || '').trim()
    if (!id || !ids.has(id)) continue
    const texto =
      o.texto != null
        ? String(o.texto)
        : o.proposto != null
          ? String(o.proposto)
          : undefined
    if ((tipo === 'replace' || tipo === 'insert_after') && texto == null) {
      continue
    }
    out.push(
      anotarRiscosOp(
        {
          op: tipo,
          id,
          texto,
          titulo: o.titulo ? String(o.titulo) : undefined,
          riscoFormatacao: Boolean(o.riscoFormatacao || o.risco_formatacao),
          clausulaJuridica: Boolean(
            o.clausulaJuridica || o.clausula_juridica,
          ),
        },
        paragrafos,
      ),
    )
  }
  return out
}

export function uidOp(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `op-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}
