/**
 * Resultado estruturado da geração Seguro-Defeso no chat.
 * O cartão da UI nasce deste objeto — nunca do texto livre da IA.
 */

export const TIPO_RESULTADO_SEGURO_DEFESO = 'seguro_defeso' as const

export type ArquivosResultadoSeguroDefeso = {
  peticaoDocx: boolean
  folhaRostoDocx: boolean
  zip: boolean
}

export type ResultadoDocumentoSeguroDefeso = {
  documentoId: string
  tipo: typeof TIPO_RESULTADO_SEGURO_DEFESO
  titulo: string
  arquivos: ArquivosResultadoSeguroDefeso
  avisos: string[]
  resumo?: { nome: string; der: string; valor: string } | null
  linhaAssumidos?: string | null
  hrefResultado?: string | null
}

const UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i

/** Monta o objeto persistido no tool card / mensagem (sem texto da peça). */
export function montarResultadoDocumentoSeguroDefeso(opts: {
  documentId: string | null | undefined
  title: string
  resumo?: { nome: string; der: string; valor: string } | null
  avisoTeste?: string | null
  avisoFiguras?: string | null
  linhaAssumidos?: string | null
  hrefResultado?: string | null
}): ResultadoDocumentoSeguroDefeso | null {
  const documentoId = String(opts.documentId || '').trim()
  if (!documentoId) return null
  const avisos: string[] = []
  if (opts.avisoTeste?.trim()) avisos.push(opts.avisoTeste.trim())
  if (opts.avisoFiguras?.trim()) avisos.push(opts.avisoFiguras.trim())
  return {
    documentoId,
    tipo: TIPO_RESULTADO_SEGURO_DEFESO,
    titulo: opts.title || 'Petição e folha de rosto prontas',
    arquivos: {
      peticaoDocx: true,
      folhaRostoDocx: true,
      zip: true,
    },
    avisos,
    resumo: opts.resumo ?? null,
    linhaAssumidos: opts.linhaAssumidos ?? null,
    hrefResultado:
      opts.hrefResultado || `/documentos/${documentoId}`,
  }
}

/**
 * Payload enxuto para o stream NDJSON / persistência do cartão.
 * Sem `texto` nem formData pesado — o card carrega do `documents` pelo id.
 */
export function dadosUiSeguroDefesoGerado(opts: {
  documentId: string | null
  title: string
  resumo?: { nome: string; der: string; valor: string } | null
  avisoTeste?: string | null
  avisoFiguras?: string | null
  assumidos?: string[]
  linhaAssumidos?: string | null
  hrefResultado?: string | null
  agentType?: string
}): Record<string, unknown> {
  const resultado = montarResultadoDocumentoSeguroDefeso({
    documentId: opts.documentId,
    title: opts.title,
    resumo: opts.resumo,
    avisoTeste: opts.avisoTeste,
    avisoFiguras: opts.avisoFiguras,
    linhaAssumidos: opts.linhaAssumidos,
    hrefResultado: opts.hrefResultado,
  })
  return {
    status: 'gerado',
    ui: 'seguro_defeso_gerado',
    documentId: opts.documentId,
    documentoId: opts.documentId,
    title: opts.title,
    titulo: opts.title,
    tipo: TIPO_RESULTADO_SEGURO_DEFESO,
    agentType: opts.agentType || null,
    // Sem texto/formData — evita NDJSON gigante que quebra o parse no client.
    formData: {},
    texto: null,
    resumo: opts.resumo || null,
    avisoTeste: opts.avisoTeste || null,
    avisoFiguras: opts.avisoFiguras || null,
    assumidos: opts.assumidos || [],
    linhaAssumidos: opts.linhaAssumidos || null,
    hrefResultado: opts.hrefResultado || null,
    avisos: resultado?.avisos || [],
    arquivos: resultado?.arquivos || {
      peticaoDocx: Boolean(opts.documentId),
      folhaRostoDocx: Boolean(opts.documentId),
      zip: Boolean(opts.documentId),
    },
    resultadoDocumento: resultado,
  }
}

/** Recupera UUID de documento em texto antigo / tool result (conversas legadas). */
export function recuperarDocumentoIdDeTexto(texto: string): string | null {
  const raw = String(texto || '')
  if (!raw.trim()) return null
  const porDoc = raw.match(
    new RegExp(`(?:/documentos/|resultado=)(${UUID_RE.source})`, 'i'),
  )
  if (porDoc?.[1]) return porDoc[1]
  const gerarPeca = raw.match(
    new RegExp(`gerar-peca\\?[^\\s)\\]"']*resultado=(${UUID_RE.source})`, 'i'),
  )
  if (gerarPeca?.[1]) return gerarPeca[1]
  return null
}

/** Enxuga result completo da ação SD antes de mandar no NDJSON da UI. */
export function enxugarResultadoSdParaUi(result: unknown): unknown {
  if (!result || typeof result !== 'object') return result
  const r = result as Record<string, unknown>
  const dados =
    r.dados && typeof r.dados === 'object'
      ? (r.dados as Record<string, unknown>)
      : null
  if (!dados) return result
  const status = String(dados.status || '')
  const ui = String(dados.ui || '')
  if (status !== 'gerado' && ui !== 'seguro_defeso_gerado') return result
  if (status === 'erro' || status === 'faltando') return result

  const documentId =
    (dados.documentId ? String(dados.documentId) : null) ||
    (dados.documentoId ? String(dados.documentoId) : null) ||
    (dados.resultadoDocumento &&
    typeof dados.resultadoDocumento === 'object' &&
    (dados.resultadoDocumento as Record<string, unknown>).documentoId
      ? String(
          (dados.resultadoDocumento as Record<string, unknown>).documentoId,
        )
      : null)

  const slimDados = dadosUiSeguroDefesoGerado({
    documentId,
    title: String(dados.title || dados.titulo || 'Petição Seguro-Defeso'),
    resumo:
      dados.resumo && typeof dados.resumo === 'object'
        ? (dados.resumo as { nome: string; der: string; valor: string })
        : null,
    avisoTeste: dados.avisoTeste ? String(dados.avisoTeste) : null,
    avisoFiguras: dados.avisoFiguras ? String(dados.avisoFiguras) : null,
    assumidos: Array.isArray(dados.assumidos)
      ? dados.assumidos.map((x) => String(x))
      : [],
    linhaAssumidos: dados.linhaAssumidos
      ? String(dados.linhaAssumidos)
      : null,
    hrefResultado: dados.hrefResultado ? String(dados.hrefResultado) : null,
    agentType: dados.agentType ? String(dados.agentType) : undefined,
  })

  return { ...r, dados: slimDados, href: null }
}
