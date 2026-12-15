/**
 * Avaliação / julgamento de peça (só sob demanda do advogado).
 * Tipos + detecção de gatilhos + parse da resposta da IA.
 */

import { createHash } from 'crypto'

export type ForcaAvaliacao = 'forte' | 'moderado' | 'fraco'

export type ModoAvaliacao = 'avaliar' | 'juiz' | 'inss'

export type CriterioAvaliacaoId =
  | 'fundamentacao'
  | 'provas'
  | 'coerencia'
  | 'requisitos'
  | 'forma'
  | 'clareza'

export const CRITERIOS_AVALIACAO: Array<{ id: CriterioAvaliacaoId; label: string }> = [
  { id: 'fundamentacao', label: 'Fundamentação jurídica' },
  { id: 'provas', label: 'Provas / documentos' },
  { id: 'coerencia', label: 'Coerência fatos × pedidos' },
  { id: 'requisitos', label: 'Requisitos do benefício' },
  { id: 'forma', label: 'Forma (CPC 319/320, competência, valor)' },
  { id: 'clareza', label: 'Clareza e tamanho' },
]

export type NotaCriterio = {
  id: CriterioAvaliacaoId
  label: string
  nota: number
  comentario?: string
}

export type PontoAvaliacao = {
  id: string
  texto: string
  trechoCitado: string
}

export type RiscoAvaliacao = {
  id: string
  tipo: 'indeferimento' | 'emenda'
  motivo: string
  comoEvitar: string
  forca: ForcaAvaliacao
}

export type DocumentoFaltante = {
  id: string
  documento: string
  paraComprovar: string
}

/** forma = ortografia/concordância/dados inconsistentes (auto-aplica). merito = estratégia (só com Aplicar). */
export type CategoriaSugestao = 'forma' | 'merito'

export type SugestaoMelhoria = {
  id: string
  titulo: string
  atual: string
  proposto: string
  status: 'pendente' | 'aplicada' | 'ignorada'
  categoria: CategoriaSugestao
}

export type VisaoJuiz = {
  disclaimer: string
  deferiria: string[]
  indeferiria: string[]
  mandariaEmendar: string[]
  fundamentacao: string
}

export type VisaoInss = {
  argumentosDefesa: Array<{ argumento: string; comoRebater: string }>
}

export type AvaliacaoPeca = {
  id: string
  modo: ModoAvaliacao
  notaGeral: number
  forcaGeral: ForcaAvaliacao
  justificativaForca: string
  criterios: NotaCriterio[]
  pontosFortes: PontoAvaliacao[]
  pontosFracos: PontoAvaliacao[]
  riscos: RiscoAvaliacao[]
  documentosFaltantes: DocumentoFaltante[]
  sugestoes: SugestaoMelhoria[]
  visaoJuiz?: VisaoJuiz | null
  visaoInss?: VisaoInss | null
  createdAt: string
  documentId?: string | null
  versaoHash: string
  agentType?: string | null
}

export type HistoricoAvaliacaoResumo = {
  id: string
  createdAt: string
  notaGeral: number
  forcaGeral: ForcaAvaliacao
  modo: ModoAvaliacao
  versaoHash: string
}

const GATILHOS_AVALIAR =
  /\b(avalie|avaliar|avalia|avalia[çc][aã]o|d[aá]\s+uma\s+nota|nota\s+geral|isso\s+passa\??|analise\s+a\s+peti[cç][aã]o|analisar\s+a\s+peti[cç][aã]o|an[aá]lise\s+da\s+pe[çc]a)\b/i

/** Só pedidos explícitos — NÃO casar “juiz federal”/“jef”/“procurador” soltos (aparecem em petições). */
const GATILHOS_JUIZ =
  /\b(julgue|julgar|o\s+que\s+o\s+juiz\s+diria|vis[aã]o\s+do\s+juiz|como\s+juiz|avalie\s+como\s+juiz)\b/i

const GATILHOS_INSS =
  /\b(vis[aã]o\s+do\s+inss|defesa\s+do\s+inss|o\s+que\s+o\s+inss\s+diria|contra\s+a\s+pe[çc]a|avalie\s+como\s+(o\s+)?inss)\b/i

/** Pedido de gerar/montar peça — não é avaliação. */
const PARECE_GERAR_PECA =
  /\b(gerar|fazer|redigir|montar|escrever|elaborar|preparar)\b[\s\S]{0,40}\b(peti|pe[çc]a|seguro[\s-]*defeso)|peti[cç][aã]o\s+inicial|seguro[\s-]*defeso/i

/** Detecta se a mensagem pede avaliação/julgamento (só sob demanda). */
export function detectaPedidoAvaliacao(texto: string): ModoAvaliacao | null {
  const t = String(texto || '').trim()
  if (!t) return null
  if (t === 'Avaliar' || t === 'avaliar') return 'avaliar'
  // Textos longos com dados de petição (endereçamento JEF etc.) não são pedido de avaliação.
  if (t.length > 280 && PARECE_GERAR_PECA.test(t)) return null
  if (PARECE_GERAR_PECA.test(t) && !GATILHOS_AVALIAR.test(t) && !GATILHOS_JUIZ.test(t) && !GATILHOS_INSS.test(t)) {
    return null
  }
  if (GATILHOS_JUIZ.test(t)) return 'juiz'
  if (GATILHOS_INSS.test(t)) return 'inss'
  if (GATILHOS_AVALIAR.test(t)) return 'avaliar'
  return null
}

export function hashVersaoConteudo(texto: string): string {
  return createHash('sha256').update(String(texto || ''), 'utf8').digest('hex').slice(0, 16)
}

function clampNota(n: unknown): number {
  const x = typeof n === 'number' ? n : Number(n)
  if (!Number.isFinite(x)) return 0
  return Math.round(Math.min(10, Math.max(0, x)) * 10) / 10
}

function forcaDe(v: unknown): ForcaAvaliacao {
  const s = String(v || '').toLowerCase()
  if (s === 'forte' || s === 'moderado' || s === 'fraco') return s
  return 'moderado'
}

function uid(prefix: string, i: number): string {
  return `${prefix}-${i}`
}

function asArray<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : []
}

/** Normaliza JSON bruto da IA para AvaliacaoPeca. */
export function normalizarAvaliacao(
  raw: Record<string, unknown>,
  opts: {
    modo: ModoAvaliacao
    documentId?: string | null
    versaoHash: string
    agentType?: string | null
    id?: string
  },
): AvaliacaoPeca {
  const criteriosRaw = asArray<Record<string, unknown>>(raw.criterios)
  const criterios: NotaCriterio[] = CRITERIOS_AVALIACAO.map((c) => {
    const found =
      criteriosRaw.find((x) => String(x.id || x.criterio || '') === c.id) ||
      criteriosRaw.find((x) => String(x.label || '').toLowerCase().includes(c.label.slice(0, 8).toLowerCase()))
    return {
      id: c.id,
      label: c.label,
      nota: clampNota(found?.nota ?? raw[`nota_${c.id}`] ?? 0),
      comentario: found?.comentario ? String(found.comentario) : undefined,
    }
  })

  const notaGeral =
    raw.notaGeral != null || raw.nota_geral != null
      ? clampNota(raw.notaGeral ?? raw.nota_geral)
      : clampNota(criterios.reduce((s, c) => s + c.nota, 0) / Math.max(1, criterios.length))

  const pontosFortes = asArray<Record<string, unknown>>(raw.pontosFortes ?? raw.pontos_fortes)
    .slice(0, 5)
    .map((p, i) => ({
      id: uid('forte', i),
      texto: String(p.texto || p.ponto || ''),
      trechoCitado: String(p.trechoCitado || p.trecho_citado || p.trecho || ''),
    }))
    .filter((p) => p.texto)

  const pontosFracos = asArray<Record<string, unknown>>(raw.pontosFracos ?? raw.pontos_fracos)
    .slice(0, 5)
    .map((p, i) => ({
      id: uid('fraco', i),
      texto: String(p.texto || p.ponto || ''),
      trechoCitado: String(p.trechoCitado || p.trecho_citado || p.trecho || ''),
    }))
    .filter((p) => p.texto)

  const riscos = asArray<Record<string, unknown>>(raw.riscos)
    .slice(0, 8)
    .map((r, i) => ({
      id: uid('risco', i),
      tipo: String(r.tipo || '') === 'emenda' ? ('emenda' as const) : ('indeferimento' as const),
      motivo: String(r.motivo || ''),
      comoEvitar: String(r.comoEvitar || r.como_evitar || ''),
      forca: forcaDe(r.forca),
    }))
    .filter((r) => r.motivo)

  const documentosFaltantes = asArray<Record<string, unknown>>(
    raw.documentosFaltantes ?? raw.documentos_faltantes,
  )
    .slice(0, 12)
    .map((d, i) => ({
      id: uid('doc', i),
      documento: String(d.documento || d.nome || ''),
      paraComprovar: String(d.paraComprovar || d.para_comprovar || d.alegacao || ''),
    }))
    .filter((d) => d.documento)

  const sugestoes = asArray<Record<string, unknown>>(raw.sugestoes ?? raw.sugestoesMelhoria)
    .slice(0, 8)
    .map((s, i) => {
      const catRaw = String(s.categoria || s.tipo || s.categoriaSugestao || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
      const categoria: CategoriaSugestao =
        catRaw === 'merito' ||
        catRaw === 'meritum' ||
        /tese|pedido|jurisprud|estrateg/.test(catRaw)
          ? 'merito'
          : catRaw === 'forma' ||
              /ortograf|concord|pontua|numera|format|cpf|inconsist/.test(catRaw)
            ? 'forma'
            : /tese|jurisprud|pedido|fundament|incluir\s+art/.test(
                  String(s.titulo || '').toLowerCase(),
                )
              ? 'merito'
              : 'forma'
      return {
        id: uid('sug', i),
        titulo: String(s.titulo || `Melhoria ${i + 1}`),
        atual: String(s.atual || ''),
        proposto: String(s.proposto || ''),
        status: 'pendente' as const,
        categoria,
      }
    })
    .filter((s) => s.proposto)

  let visaoJuiz: VisaoJuiz | null = null
  const vj = (raw.visaoJuiz ?? raw.visao_juiz) as Record<string, unknown> | undefined
  if (opts.modo === 'juiz' || vj) {
    visaoJuiz = {
      disclaimer:
        'Simulação para apoio. Não é previsão de resultado.',
      deferiria: asArray<string>(vj?.deferiria).map(String).filter(Boolean).slice(0, 8),
      indeferiria: asArray<string>(vj?.indeferiria).map(String).filter(Boolean).slice(0, 8),
      mandariaEmendar: asArray<string>(vj?.mandariaEmendar ?? vj?.mandaria_emendar)
        .map(String)
        .filter(Boolean)
        .slice(0, 8),
      fundamentacao: String(vj?.fundamentacao || raw.fundamentacao_juiz || ''),
    }
  }

  let visaoInss: VisaoInss | null = null
  const vi = (raw.visaoInss ?? raw.visao_inss) as Record<string, unknown> | undefined
  if (opts.modo === 'inss' || vi) {
    const args = asArray<Record<string, unknown>>(vi?.argumentosDefesa ?? vi?.argumentos_defesa)
    visaoInss = {
      argumentosDefesa: args
        .slice(0, 8)
        .map((a) => ({
          argumento: String(a.argumento || a.tese || ''),
          comoRebater: String(a.comoRebater || a.como_rebater || a.rebater || ''),
        }))
        .filter((a) => a.argumento),
    }
  }

  return {
    id: opts.id || `aval-${Date.now()}`,
    modo: opts.modo,
    notaGeral,
    forcaGeral: forcaDe(raw.forcaGeral ?? raw.forca_geral),
    justificativaForca: String(
      raw.justificativaForca || raw.justificativa_forca || raw.justificativa || '',
    ),
    criterios,
    pontosFortes,
    pontosFracos,
    riscos,
    documentosFaltantes,
    sugestoes,
    visaoJuiz,
    visaoInss,
    createdAt: new Date().toISOString(),
    documentId: opts.documentId ?? null,
    versaoHash: opts.versaoHash,
    agentType: opts.agentType ?? null,
  }
}

export function parseJsonAvaliacao(raw: string): Record<string, unknown> | null {
  const t = String(raw || '').trim()
  if (!t) return null
  try {
    return JSON.parse(t) as Record<string, unknown>
  } catch {
    const m = t.match(/\{[\s\S]*\}/)
    if (!m) return null
    try {
      return JSON.parse(m[0]) as Record<string, unknown>
    } catch {
      return null
    }
  }
}

export function systemPromptAvaliacao(modo: ModoAvaliacao): string {
  const base = `Você é consultora jurídica sênior da plataforma Marple, especializada em Direito Previdenciário e JEF.

O advogado pediu AVALIAÇÃO da peça. Avalie a peça COMPLETA (texto + anexos/resumo de anexos fornecidos), não só um trecho.

Responda SOMENTE JSON válido (sem markdown), neste formato:
{
  "notaGeral": 0-10,
  "forcaGeral": "forte" | "moderado" | "fraco",
  "justificativaForca": "frase curta — NUNCA percentual nem 'garantido'",
  "criterios": [
    { "id": "fundamentacao", "nota": 0-10, "comentario": "..." },
    { "id": "provas", "nota": 0-10, "comentario": "..." },
    { "id": "coerencia", "nota": 0-10, "comentario": "..." },
    { "id": "requisitos", "nota": 0-10, "comentario": "..." },
    { "id": "forma", "nota": 0-10, "comentario": "..." },
    { "id": "clareza", "nota": 0-10, "comentario": "..." }
  ],
  "pontosFortes": [ { "texto": "...", "trechoCitado": "trecho literal da peça" } ],
  "pontosFracos": [ { "texto": "...", "trechoCitado": "trecho literal da peça" } ],
  "riscos": [
    { "tipo": "indeferimento"|"emenda", "motivo": "...", "comoEvitar": "...", "forca": "forte"|"moderado"|"fraco" }
  ],
  "documentosFaltantes": [ { "documento": "...", "paraComprovar": "alegação X" } ],
  "sugestoes": [
    {
      "titulo": "...",
      "categoria": "forma" | "merito",
      "atual": "trecho EXATO da peça",
      "proposto": "texto pronto substituto"
    }
  ]
}

Regras obrigatórias:
- Nunca prometa resultado nem dê percentual de chance "garantido". Use só forte/moderado/fraco com justificativa.
- Cite lei, súmula e jurisprudência só com fonte identificável (ex.: Lei 8.213/91 art. X, Súmula 149 STJ). Se não tiver certeza do número do processo, diga "confira" — NÃO invente.
- Máximo 5 pontos fortes e 5 fracos; cada um COM trecho citado (cópia literal curta).
- Em "sugestoes", "atual" deve ser cópia literal para replace; até 5 sugestões.
- categoria "forma": ortografia, concordância, pontuação, numeração, formatação, dados inconsistentes evidentes (nome/CPF diferentes no texto). A plataforma APLICA essas automaticamente.
- categoria "merito": incluir tese, mudar pedido, acrescentar jurisprudência ou mudar estratégia — NÃO auto-aplicar.
- Requisitos: carência, qualidade de segurado, idade/tempo, incapacidade etc. conforme o benefício.
- Forma: CPC arts. 319/320, competência, valor da causa.
- Idioma: português brasileiro.
- Avalie o TEXTO PURO (sem HTML). Não invente trechos que não existam na peça.`

  if (modo === 'juiz') {
    return `${base}

MODO VISÃO DO JUIZ (obrigatório): responda como juiz federal de JEF analisando a inicial.
Inclua no JSON:
"visaoJuiz": {
  "deferiria": ["..."],
  "indeferiria": ["..."],
  "mandariaEmendar": ["..."],
  "fundamentacao": "fundamentação sucinta no tom de decisão interlocutória/despacho"
}
No topo conceitual: deixe claro que é simulação — o disclaimer será exibido pela UI.`
  }

  if (modo === 'inss') {
    return `${base}

MODO VISÃO DO INSS/PROCURADOR (obrigatório):
Inclua no JSON:
"visaoInss": {
  "argumentosDefesa": [
    { "argumento": "tese típica da defesa", "comoRebater": "como a parte autora pode rebater" }
  ]
}`
  }

  return base
}
