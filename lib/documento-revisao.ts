/**
 * Status de revisão do documento (F1-09 / F1-10 / Prompt M).
 * Download liberado somente com `revisado`.
 */

import {
  CHAVE_FORM_REVISAO,
  GRAVIDADES_PONTO,
  type GravidadePonto,
  type PayloadFormRevisao,
  type PontoAtencaoRevisao,
} from '@/lib/ia/revisao/tipos'

export const REVISAO_STATUS = [
  'pendente',
  'em_revisao',
  'revisado',
  'erro',
] as const

export type RevisaoStatus = (typeof REVISAO_STATUS)[number]

export type { GravidadePonto, PontoAtencaoRevisao, PayloadFormRevisao }

export const MSG_REVISAO_ANDAMENTO = 'Revisão em andamento…'
export const MSG_REVISAO_ERRO =
  'Não foi possível concluir a revisão deste documento.'
export const MSG_DOWNLOAD_BLOQUEADO_REVISAO =
  'Download bloqueado: a revisão do documento ainda não terminou.'

/** Aviso obrigatório em rodapé e no download (Prompt M). */
export const AVISO_RESPONSABILIDADE_IA =
  'Documento gerado com auxílio de IA. Revisão e responsabilidade do advogado.'

export function normalizarRevisaoStatus(
  raw: unknown,
): RevisaoStatus | null {
  if (typeof raw !== 'string') return null
  const v = raw.trim().toLowerCase()
  if ((REVISAO_STATUS as readonly string[]).includes(v)) {
    return v as RevisaoStatus
  }
  return null
}

/** true se o download pode ser liberado. null/legado → libera (pré-migration). */
export function downloadLiberado(status: RevisaoStatus | null | undefined): boolean {
  if (status == null) return true
  return status === 'revisado'
}

export function downloadBloqueadoPorRevisao(
  status: RevisaoStatus | null | undefined,
): boolean {
  return status === 'pendente' || status === 'em_revisao'
}

export function revisaoComErro(status: RevisaoStatus | null | undefined): boolean {
  return status === 'erro'
}

export function revisaoEmAndamento(
  status: RevisaoStatus | null | undefined,
): boolean {
  return status === 'pendente' || status === 'em_revisao'
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v)
}

function gravidadeOk(raw: unknown): GravidadePonto {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
  if ((GRAVIDADES_PONTO as readonly string[]).includes(s)) {
    return s as GravidadePonto
  }
  return 'media'
}

function pontoDeUnknown(item: unknown, i: number): PontoAtencaoRevisao | null {
  if (!isRecord(item)) return null
  const problema = String(item.problema || item.mensagem || '').trim()
  const sugestao = String(item.sugestao || '').trim()
  if (!problema && !sugestao) return null
  const fonteRaw = String(item.fonte || 'sistema').toLowerCase()
  const fonte =
    fonteRaw === 'haiku' || fonteRaw === 'sonnet' || fonteRaw === 'sistema'
      ? fonteRaw
      : 'sistema'
  return {
    id: String(item.id || `ponto-${i}`),
    gravidade: gravidadeOk(item.gravidade),
    trecho: String(item.trecho || '(documento)').trim(),
    problema: problema || 'Ponto de atenção',
    sugestao: sugestao || 'Revisar manualmente.',
    fonte,
    categoria: item.categoria != null ? String(item.categoria) : undefined,
  }
}

/** Extrai pontos de `revisao_pontos` (coluna) ou `form_data._revisao_ia`. */
export function extrairPontosAtencao(opts: {
  revisaoPontos?: unknown
  formData?: unknown
}): PontoAtencaoRevisao[] {
  if (Array.isArray(opts.revisaoPontos)) {
    return opts.revisaoPontos
      .map((p, i) => pontoDeUnknown(p, i))
      .filter((p): p is PontoAtencaoRevisao => p != null)
  }

  if (isRecord(opts.formData)) {
    const raw = opts.formData[CHAVE_FORM_REVISAO]
    if (isRecord(raw) && Array.isArray(raw.pontos)) {
      return raw.pontos
        .map((p, i) => pontoDeUnknown(p, i))
        .filter((p): p is PontoAtencaoRevisao => p != null)
    }
    if (Array.isArray(raw)) {
      return raw
        .map((p, i) => pontoDeUnknown(p, i))
        .filter((p): p is PontoAtencaoRevisao => p != null)
    }
  }

  return []
}

export function payloadRevisaoDoForm(
  formData: unknown,
): PayloadFormRevisao | null {
  if (!isRecord(formData)) return null
  const raw = formData[CHAVE_FORM_REVISAO]
  if (!isRecord(raw)) return null
  const pontos = Array.isArray(raw.pontos)
    ? raw.pontos
        .map((p, i) => pontoDeUnknown(p, i))
        .filter((p): p is PontoAtencaoRevisao => p != null)
    : []
  return {
    pontos,
    concluidaEm: String(raw.concluidaEm || ''),
    erroMensagem:
      raw.erroMensagem != null ? String(raw.erroMensagem) : null,
  }
}

export function labelGravidade(g: GravidadePonto): string {
  switch (g) {
    case 'critica':
      return 'Crítica'
    case 'alta':
      return 'Alta'
    case 'media':
      return 'Média'
    case 'baixa':
      return 'Baixa'
    default:
      return g
  }
}
