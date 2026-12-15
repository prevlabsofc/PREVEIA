/**
 * Tipos/constantes e helpers de conferência seguros para o browser.
 * (Sem fs/path/pizzip — pode ir no bundle de cliente.)
 */

export const CLASSIFICACAO_APTA = 'APTA À REVISÃO FINAL' as const
export const CLASSIFICACAO_PENDENTE = 'PENDENTE DE COMPLEMENTAÇÃO' as const

export type ClassificacaoConferencia =
  | typeof CLASSIFICACAO_APTA
  | typeof CLASSIFICACAO_PENDENTE

export type RelatorioConferenciaSeguroDefeso = {
  ponto01_conferencia_cadastral: string
  ponto02_conferencia_documental: string
  ponto03_entrevista_administrativa: string
  ponto04_estrategia_juridica: string
  ponto05_alteracoes_na_matriz: string
  ponto06_conclusao: string
  classificacao: ClassificacaoConferencia
  /** Divergências folha ↔ petição (bloqueiam confirmação). */
  divergencias_folha_peticao?: string[]
  /** Campos com [PENDENTE] na folha/petição. */
  pendencias?: string[]
  /** Avisos não bloqueantes (ex.: sem logo, IA omitida por cota). */
  avisos?: string[]
  /** true quando os 6 pontos vieram só do motor determinístico (sem IA). */
  sem_ia?: boolean
  /** Ajustes de linguagem feitos (antes → depois), para o advogado conferir. */
  ajustes_linguagem?: Array<{ antes: string; depois: string }>
}

const KEYS_PONTOS = [
  'ponto01_conferencia_cadastral',
  'ponto02_conferencia_documental',
  'ponto03_entrevista_administrativa',
  'ponto04_estrategia_juridica',
  'ponto05_alteracoes_na_matriz',
  'ponto06_conclusao',
] as const

function asStr(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

function normalizarClassificacao(raw: string): ClassificacaoConferencia | null {
  const u = raw
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
  if (u.includes('APTA') && u.includes('REVISAO')) return CLASSIFICACAO_APTA
  if (u.includes('PENDENTE')) return CLASSIFICACAO_PENDENTE
  if (raw === CLASSIFICACAO_APTA) return CLASSIFICACAO_APTA
  if (raw === CLASSIFICACAO_PENDENTE) return CLASSIFICACAO_PENDENTE
  return null
}

/** Valida JSON do relatório; retorna null se inválido. */
export function validarRelatorioConferencia(
  raw: unknown,
): RelatorioConferenciaSeguroDefeso | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const out: Partial<RelatorioConferenciaSeguroDefeso> = {}
  for (const k of KEYS_PONTOS) {
    const s = asStr(o[k])
    if (!s) return null
    out[k] = s
  }
  const clas = normalizarClassificacao(asStr(o.classificacao))
  if (!clas) return null
  out.classificacao = clas

  const div = o.divergencias_folha_peticao
  if (Array.isArray(div)) {
    out.divergencias_folha_peticao = div
      .filter((x): x is string => typeof x === 'string')
      .map((s) => s.trim())
      .filter(Boolean)
  }
  const pend = o.pendencias
  if (Array.isArray(pend)) {
    out.pendencias = pend
      .filter((x): x is string => typeof x === 'string')
      .map((s) => s.trim())
      .filter(Boolean)
  }
  const avisos = o.avisos
  if (Array.isArray(avisos)) {
    out.avisos = avisos
      .filter((x): x is string => typeof x === 'string')
      .map((s) => s.trim())
      .filter(Boolean)
  }
  if (o.sem_ia === true) out.sem_ia = true
  const aj = o.ajustes_linguagem
  if (Array.isArray(aj)) {
    out.ajustes_linguagem = aj
      .filter(
        (x): x is { antes: string; depois: string } =>
          !!x &&
          typeof x === 'object' &&
          typeof (x as { antes?: unknown }).antes === 'string' &&
          typeof (x as { depois?: unknown }).depois === 'string',
      )
      .map((x) => ({
        antes: String(x.antes).trim().slice(0, 120),
        depois: String(x.depois).trim().slice(0, 120),
      }))
      .filter((x) => x.antes && x.depois)
  }
  return out as RelatorioConferenciaSeguroDefeso
}

/** Extrai JSON de resposta da IA (bloco puro ou fenced). */
export function extrairJsonRelatorio(
  texto: string,
): RelatorioConferenciaSeguroDefeso | null {
  const raw = String(texto || '').trim()
  if (!raw) return null
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1]!.trim() : raw
  try {
    return validarRelatorioConferencia(JSON.parse(candidate))
  } catch {
    const start = candidate.indexOf('{')
    const end = candidate.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return validarRelatorioConferencia(
          JSON.parse(candidate.slice(start, end + 1)),
        )
      } catch {
        return null
      }
    }
    return null
  }
}

export function relatorioPermiteConfirmacao(
  rel: RelatorioConferenciaSeguroDefeso | null,
  pendenciasFolha: string[],
): boolean {
  if (!rel) return false
  if (rel.classificacao !== CLASSIFICACAO_APTA) return false
  if (pendenciasFolha.length > 0) return false
  if ((rel.divergencias_folha_peticao || []).length > 0) return false
  if ((rel.pendencias || []).length > 0) return false
  return true
}

export type EntradaRelatorioDeterministico = {
  pendenciasFolha: string[]
  divergencias: string[]
  avisosPeca: string[]
  avisosFolha: string[]
  avisosExtras?: string[]
  pendenciasQuestionario?: string[]
  modeloFolhaDisponivel: boolean
  resumo: {
    temNome: boolean
    temCpf: boolean
    protocolo: string
    der: string
    houveRecurso: boolean | null
    temEntrevista: boolean
    temTeses: boolean
  }
}

/**
 * Relatório estruturado sem IA (cota esgotada ou falha).
 * Não inventa análise jurídica — só consolida pendências/divergências conhecidas.
 */
export function montarRelatorioDeterministico(
  entrada: EntradaRelatorioDeterministico,
): RelatorioConferenciaSeguroDefeso {
  const pend = [
    ...entrada.pendenciasFolha,
    ...(entrada.pendenciasQuestionario || []).map((p) => `[PENDENTE: ${p}]`),
  ]
  const div = [...entrada.divergencias]
  const avisos = [
    ...entrada.avisosFolha,
    ...entrada.avisosPeca,
    ...(entrada.avisosExtras || []),
    'Parte de IA omitida — relatório determinístico (sem análise discursiva).',
  ]

  const cadParts = [
    entrada.resumo.temNome ? 'Nome informado.' : 'Nome ausente.',
    entrada.resumo.temCpf ? 'CPF informado.' : 'CPF ausente.',
    entrada.resumo.protocolo
      ? `Protocolo: ${entrada.resumo.protocolo}.`
      : 'Protocolo ausente.',
    entrada.resumo.der ? `DER: ${entrada.resumo.der}.` : 'DER ausente.',
    pend.length
      ? `Pendências cadastrais/folha: ${pend.join('; ')}.`
      : 'Sem pendências cadastrais listadas automaticamente.',
  ]

  const docParts = [
    entrada.modeloFolhaDisponivel
      ? 'Modelo oficial de folha de rosto disponível.'
      : 'Modelo oficial de folha de rosto indisponível.',
    div.length
      ? `Divergências folha↔petição: ${div.join('; ')}.`
      : 'Sem divergências folha↔petição detectadas automaticamente.',
  ]

  const entParts = [
    entrada.resumo.temEntrevista
      ? 'Entrevista integral preenchida no formulário.'
      : 'Entrevista integral vazia.',
    entrada.resumo.temTeses
      ? 'Teses individualizadas preenchidas.'
      : 'Teses individualizadas vazias.',
  ]

  const classificacao: ClassificacaoConferencia =
    pend.length > 0 || div.length > 0 || !entrada.modeloFolhaDisponivel
      ? CLASSIFICACAO_PENDENTE
      : CLASSIFICACAO_APTA

  return {
    ponto01_conferencia_cadastral: cadParts.join(' '),
    ponto02_conferencia_documental: docParts.join(' '),
    ponto03_entrevista_administrativa: entParts.join(' '),
    ponto04_estrategia_juridica:
      'Análise de estratégia jurídica pela IA não disponível neste relatório.',
    ponto05_alteracoes_na_matriz:
      'Sem avaliação de alterações na matriz pela IA neste relatório.',
    ponto06_conclusao: [
      `Classificação automática: ${classificacao}.`,
      entrada.resumo.houveRecurso === true
        ? 'Caso com recurso administrativo informado.'
        : entrada.resumo.houveRecurso === false
          ? 'Caso sem recurso administrativo informado.'
          : 'Campo pendente: houve recurso.',
      avisos[avisos.length - 1],
    ].join(' '),
    classificacao,
    divergencias_folha_peticao: div,
    pendencias: pend,
    avisos,
    sem_ia: true,
  }
}

export const SCHEMA_RELATORIO_CONFERENCIA_HINT = `{
  "ponto01_conferencia_cadastral": "string",
  "ponto02_conferencia_documental": "string",
  "ponto03_entrevista_administrativa": "string",
  "ponto04_estrategia_juridica": "string",
  "ponto05_alteracoes_na_matriz": "string",
  "ponto06_conclusao": "string",
  "classificacao": "APTA À REVISÃO FINAL" | "PENDENTE DE COMPLEMENTAÇÃO",
  "divergencias_folha_peticao": ["..."],
  "pendencias": ["..."],
  "ajustes_linguagem": [{ "antes": "trecho", "depois": "trecho" }]
}`
