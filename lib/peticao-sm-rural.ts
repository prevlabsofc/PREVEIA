/**
 * Template visual fiel ao modelo Custódio Advogados para
 * Salário-Maternidade — Segurada Especial (salario-maternidade-rural).
 *
 * A IA devolve marcadores <<<SECAO>>>…<<<END_SECAO>>>. Este módulo
 * canonicaliza nomes malformados, extrai o miolo e NUNCA deixa as tags
 * (nem o JSON da timeline) vazarem para o HTML/PDF.
 */

import {
  type DadosAdvogadoPeticao,
  type EstiloPeticao,
  corrigirLocalNoTexto,
  formatarLocalData,
  limparMarkdownResidual,
  resolverLocalAdvogado,
} from '@/lib/peticao-export'
import { valorCausaSalarioMaternidade } from '@/lib/salario-minimo'
import { ASSINATURA_ESPACO_CM, ASSINATURA_MAX_ALTURA_CM } from '@/lib/assinatura-escritorio'
import {
  caixaTitulo,
  caixaTituloSeMinusculo,
  caixaTituloSeUniforme,
  chaveEnderecoComparavel,
  formatarCEP,
  formatarEnderecoAutorPeticao,
  formatarEnderecoRuaAutorPeticao,
  formatarMunicipioUfAutor,
  inteiramenteMinusculo,
  normalizarCepEmTexto,
} from '@/lib/formatar-endereco'
import { resolverEnderecamentoJuizo } from '@/lib/jurisdicao/enderecamento-juizo'
import {
  formatarSubsecaoUf,
  sugerirSubsecaoJudiciaria,
} from '@/lib/jurisdicao/subsecoes'
import { valorOuCompletar } from '@/lib/peticao/completar'
import {
  textoCitacaoInss,
  CITACAO_INSS_SEM_ENDERECO,
} from '@/lib/peticoes/fundamentos'
import { textoQualificacaoInssFixa } from '@/lib/peticoes/inss'
import {
  htmlComNegritoNomeInss,
  normalizarCaixaAltaEmBloco,
  normalizarNomeAberturaQualificacao,
} from '@/lib/peticoes/formatacao-peticao'

export type TimelineLabelLayout = {
  i: number
  x: number
  above: boolean
  blocoW: number
  dataY: number
  titleYs: number[]
  detailY: number | null
  blocoTop: number
  blocoBottom: number
}

export const AGENT_SM_RURAL = 'salario-maternidade-rural'

/** Mensagem exibida quando a geração Claude truncou / seções ficaram vazias. */
export const ERRO_GERACAO_INTERROMPIDA =
  'A geração foi interrompida. Tente novamente.'

export type TimelineEstilo = 'horizontal' | 'vertical' | 'none'

export type TimelineEvento = {
  data: string
  titulo: string
  detalhe?: string
}

export type TimelineData = {
  nome: string
  atividade: string
  local: string
  estilo?: TimelineEstilo
  eventos: TimelineEvento[]
  /** Sexo da criança (masculino/feminino) — flexiona "Nascimento do filho/da filha". */
  sexoCrianca?: string
}

export type QuadroRow = { campo: string; valor: string }
export type Prioridades = { idoso: boolean; deficiente: boolean; menor: boolean }

/** Bloco "DA …:" da seção I (todos os subtítulos, não só o primeiro). */
export type PreliminarBloco = { titulo: string; corpo: string }

/** Conteúdo parseado da petição SM — fonte única para HTML/PDF e DOCX. */
export type ConteudoSmRural = {
  meta: { tipoAcao: string; juizoDigital: boolean; prioridades: Prioridades }
  enderecoTexto: string
  qualificacao: string
  titulo: string
  subtitulo: string
  emFace: string
  preliminares: PreliminarBloco[]
  quadro: QuadroRow[]
  sinteseAntes: string
  /** Timeline parseada; no DOCX vira PNG (sharp) ou tabela fallback. */
  timeline: TimelineData | null
  sinteseDepois: string
  provas: string[]
  provasFecho: string
  fundamentacao: string
  pedidos: string[]
  fechamentoExtra: string
  localData: string
  assinaturas: { nome: string; oab: string }[]
  planilha: { rows: QuadroRow[]; nota: string }
  /** Nome da parte autora — negrito no HTML/DOCX. */
  nomeCliente: string
}

function escapar(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const ANO_MIN = 1900
const ANO_MAX = () => Math.min(2100, new Date().getFullYear() + 1)

/**
 * Valida/normaliza datas BR para o PDF. Ano deve ter 4 dígitos e cair em
 * 1900..(ano atual+1, máx 2100). Valores absurdos → "A informar".
 * Textos sem dígitos (ex.: "Infância") passam intactos.
 */
export function sanitizarDataPeticao(
  valor: string,
  fallback = 'A informar',
): string {
  const raw = String(valor || '').trim()
  if (!raw) return fallback
  if (!/\d/.test(raw)) return raw

  const anoOk = (y: number) => y >= ANO_MIN && y <= ANO_MAX()

  const fmt = (d: number, m: number, y: number) => {
    if (!anoOk(y) || m < 1 || m > 12 || d < 1 || d > 31) return null
    return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`
  }

  const expandYear = (yStr: string): number => {
    const n = Number.parseInt(yStr, 10)
    if (yStr.length === 2) return n >= 50 ? 1900 + n : 2000 + n
    return n
  }

  // dd/mm/yyyy | dd-mm-yyyy | dd.mm.yyyy
  let m = raw.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/)
  if (m) {
    const out = fmt(
      Number.parseInt(m[1], 10),
      Number.parseInt(m[2], 10),
      expandYear(m[3]),
    )
    return out || fallback
  }

  // yyyy-mm-dd (ISO / input date)
  m = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) {
    const out = fmt(
      Number.parseInt(m[3], 10),
      Number.parseInt(m[2], 10),
      Number.parseInt(m[1], 10),
    )
    return out || fallback
  }

  // Ano isolado (4 dígitos)
  m = raw.match(/^(\d{4})$/)
  if (m) {
    const y = Number.parseInt(m[1], 10)
    return anoOk(y) ? String(y) : fallback
  }

  // Substitui datas embutidas em texto maior
  const re = /(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/g
  if (re.test(raw)) {
    return raw.replace(re, (piece) => sanitizarDataPeticao(piece, fallback))
  }

  // ISO embutido
  const reIso = /(\d{4})-(\d{2})-(\d{2})/g
  if (reIso.test(raw)) {
    return raw.replace(reIso, (piece) => sanitizarDataPeticao(piece, fallback))
  }

  return raw
}

/** Campos do quadro cujos valores são tipicamente datas. */
function campoEhData(campo: string): boolean {
  return /data|nascimento|requer|indefer|der\.?\s*adm|req\.?\s*adm/i.test(campo)
}

/**
 * Nome de arquivo PDF: peticao-salario-maternidade-francisca-lima-souza
 */
export function slugArquivoPeticaoSm(nomeCliente: string): string {
  const slug = String(nomeCliente || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
  return `peticao-salario-maternidade-${slug || 'cliente'}`
}

const MARCADOR_RE = /<<<\s*\/?\s*([A-Z0-9_]+)\s*>>>/gi

function compactTag(name: string): string {
  return String(name || '')
    .replace(/[^A-Z0-9]/gi, '')
    .toUpperCase()
}

/** Nomes canônicos a partir da forma compacta (absorve <<<ENDIIANTES>>> etc.). */
const CANON_BY_COMPACT: Record<string, string> = {
  SMRURALV2: 'SM_RURAL_V2',
  META: 'META',
  ENDMETA: 'END_META',
  ENDERECO: 'ENDERECO',
  ENDENDERECO: 'END_ENDERECO',
  QUALIFICACAO: 'QUALIFICACAO',
  ENDQUALIFICACAO: 'END_QUALIFICACAO',
  TITULO: 'TITULO',
  SUBTITULO: 'SUBTITULO',
  ENDTITULO: 'END_TITULO',
  EMFACE: 'EM_FACE',
  ENDEMFACE: 'END_EM_FACE',
  IPRELIMINARES: 'I_PRELIMINARES',
  ENDI: 'END_I',
  IIQUADRO: 'II_QUADRO',
  ENDII: 'END_II',
  IIISINTESEANTES: 'III_SINTESE_ANTES',
  IIIANTES: 'III_SINTESE_ANTES',
  ENDIIIANTES: 'END_III_ANTES',
  ENDIIANTES: 'END_III_ANTES',
  ENDIIISINTESEANTES: 'END_III_ANTES',
  ENDIPRELIMINARES: 'END_I',
  ENDIIQUADRO: 'END_II',
  ENDIIISINTESEDEPOIS: 'END_III_DEPOIS',
  ENDIVPROVAS: 'END_IV',
  ENDVFUNDAMENTACAO: 'END_V',
  ENDVIPEDIDOS: 'END_VI',
  TIMELINE: 'TIMELINE',
  ENDTIMELINE: 'END_TIMELINE',
  IIISINTESEDEPOIS: 'III_SINTESE_DEPOIS',
  IIIDEPOIS: 'III_SINTESE_DEPOIS',
  ENDIIIDEPOIS: 'END_III_DEPOIS',
  ENDIIDEPOIS: 'END_III_DEPOIS',
  IVPROVAS: 'IV_PROVAS',
  ENDIV: 'END_IV',
  IVFECHO: 'IV_FECHO',
  ENDIVFECHO: 'END_IV_FECHO',
  VFUNDAMENTACAO: 'V_FUNDAMENTACAO',
  ENDV: 'END_V',
  VIPEDIDOS: 'VI_PEDIDOS',
  ENDVI: 'END_VI',
  FECHAMENTO: 'FECHAMENTO',
  ENDFECHAMENTO: 'END_FECHAMENTO',
  PLANILHA: 'PLANILHA',
  ENDPLANILHA: 'END_PLANILHA',
}

/** Normaliza marcadores da IA (nomes errados, espaços) para a forma canônica. */
export function canonicalizarMarcadoresSm(text: string): string {
  return String(text || '').replace(MARCADOR_RE, (_m, name: string) => {
    const canon = CANON_BY_COMPACT[compactTag(name)]
    return canon ? `<<<${canon}>>>` : ''
  })
}

const CHECK_PROTEGIDO = '\uE000'

/**
 * Aplica `limparMarkdownResidual` só nos trechos ENTRE marcadores.
 * O limpador remove tags HTML curtas sem diferenciar caixa (`<i…>`, `<sub…>`,
 * `<em…>`), o que destruiria `<<<IV_PROVAS>>>`, `<<<SUBTITULO>>>` etc. se o
 * marcador estivesse dentro do trecho limpo. O ✓ de início de linha é
 * preservado para a detecção de provas.
 */
function limparTextoEntreMarcadores(text: string): string {
  return String(text || '')
    .split(/(<<<[A-Z0-9_]+>>>)/)
    .map((parte) => {
      if (/^<<<[A-Z0-9_]+>>>$/.test(parte)) return parte
      const protegido = parte.replace(/^([ \t]*)✓/gm, `$1${CHECK_PROTEGIDO}`)
      const limpo = limparMarkdownResidual(protegido).split(CHECK_PROTEGIDO).join('✓')
      const lead = /^\s*\n/.test(parte) ? '\n' : ''
      const trail = /\n\s*$/.test(parte) ? '\n' : ''
      return limpo ? `${lead}${limpo}${trail}` : lead || trail
    })
    .join('')
}

/** Remove qualquer <<<TAG>>> residual do texto/HTML. */
export function stripMarcadoresSm(text: string): string {
  // Remove metadados internos antes dos marcadores (tipo_acao, juizo_digital…).
  let s = String(text || '')
    .replace(/<<<\s*META\s*>>>[\s\S]*?<<<\s*END_META\s*>>>/gi, '')
    .replace(/^\s*tipo_acao\s*:\s*.+$/gim, '')
    .replace(/^\s*juizo_digital\s*:\s*.+$/gim, '')
    .replace(/^\s*prioridade_(idoso|deficiente|menor)\s*:\s*.+$/gim, '')
  return s
    .replace(/<<<[^>]*>>>/g, '')
    .replace(/<<\s*\/?\s*[A-Z0-9_]*\s*>>/gi, '')
    .replace(/<<\s*>>/g, '')
    .replace(/&lt;&lt;&lt;[^&]*&gt;&gt;&gt;/gi, '')
    .replace(/&lt;&lt;\s*&gt;&gt;/gi, '')
}

const TITULO_SM_PADRAO =
  'AÇÃO PREVIDENCIÁRIA DE CONCESSÃO DE SALÁRIO-MATERNIDADE'
/** Fallback neutro — NÃO forçar feminino (homem pode requerer SM). */
export const SUBTITULO_SM_NEUTRO = '(SEGURADO(A) ESPECIAL – AGRICULTOR(A))'
export const SUBTITULO_SM_MASCULINO = '(SEGURADO ESPECIAL – AGRICULTOR)'
export const SUBTITULO_SM_FEMININO = '(SEGURADA ESPECIAL – AGRICULTORA)'
/** Alias histórico (feminino). Preferir subtituloSmPorSexoEAtividade. */
export const SUBTITULO_SM_PADRAO = SUBTITULO_SM_FEMININO

const SUBTITULO_PAREN_RE =
  /\(\s*SEGURAD[OA](?:\(A\))?\s+ESPECIAL\s*[–—\-]\s*(?:AGRICULTOR(?:A|\(A\))?|PESCADOR(?:A|\(A\))?(?:\s+ARTESANAL)?|EXTRATIVISTA)\s*\)/gi

export const TIPO_ACAO_SM_NEUTRO = 'SALÁRIO-MATERNIDADE – SEGURADO(A) ESPECIAL'
export const TIPO_ACAO_SM_MASCULINO = 'SALÁRIO-MATERNIDADE – SEGURADO ESPECIAL'
export const TIPO_ACAO_SM_FEMININO = 'SALÁRIO-MATERNIDADE – SEGURADA ESPECIAL'

export function normalizarSexoParteAutora(
  sexoRaw?: string | null,
): 'masculino' | 'feminino' | '' {
  const s = String(sexoRaw || '').trim().toLowerCase()
  if (s === 'masculino' || s === 'm' || s === 'male' || s === 'homem') return 'masculino'
  if (s === 'feminino' || s === 'f' || s === 'female' || s === 'mulher') return 'feminino'
  return ''
}

/** Chave de atividade para subtítulo (agricultor | pescador | extrativista). */
export function chaveAtividadeSm(atividadeRaw?: string | null): string {
  const s = String(atividadeRaw || '').toLowerCase()
  if (/pescador/.test(s)) return 'pescador'
  if (/extrativista/.test(s)) return 'extrativista'
  if (/agricultor/.test(s)) return 'agricultor'
  return ''
}

function labelAtividadeSubtitulo(
  chave: string,
  sexo: 'masculino' | 'feminino' | '',
): string {
  if (chave === 'pescador') {
    if (sexo === 'feminino') return 'PESCADORA ARTESANAL'
    if (sexo === 'masculino') return 'PESCADOR ARTESANAL'
    return 'PESCADOR(A) ARTESANAL'
  }
  if (chave === 'extrativista') return 'EXTRATIVISTA'
  if (sexo === 'feminino') return 'AGRICULTORA'
  if (sexo === 'masculino') return 'AGRICULTOR'
  return 'AGRICULTOR(A)'
}

/**
 * Subtítulo a partir do sexo + profissão/atividade (nunca fixo em agricultora).
 */
export function subtituloSmPorSexoEAtividade(
  sexoRaw?: string | null,
  atividadeRaw?: string | null,
): string {
  const sexo = normalizarSexoParteAutora(sexoRaw)
  const chave = chaveAtividadeSm(atividadeRaw) || 'agricultor'
  const seg =
    sexo === 'feminino'
      ? 'SEGURADA ESPECIAL'
      : sexo === 'masculino'
        ? 'SEGURADO ESPECIAL'
        : 'SEGURADO(A) ESPECIAL'
  return `(${seg} – ${labelAtividadeSubtitulo(chave, sexo)})`
}

/** @deprecated Preferir subtituloSmPorSexoEAtividade com a profissão. */
export function subtituloSmPorSexo(sexoRaw?: string | null): string {
  return subtituloSmPorSexoEAtividade(sexoRaw, 'agricultor')
}

/** Quadro de tipo da ação — gênero concordante. */
export function tipoAcaoSmPorSexo(sexoRaw?: string | null): string {
  const sexo = normalizarSexoParteAutora(sexoRaw)
  if (sexo === 'feminino') return TIPO_ACAO_SM_FEMININO
  if (sexo === 'masculino') return TIPO_ACAO_SM_MASCULINO
  return TIPO_ACAO_SM_NEUTRO
}

/** Flexiona SEGURADO/SEGURADA no tipo_acao já gerado. */
export function flexionarTipoAcaoSm(
  tipoRaw?: string | null,
  sexoRaw?: string | null,
): string {
  const sexo = normalizarSexoParteAutora(sexoRaw)
  const base = String(tipoRaw || '').trim() || tipoAcaoSmPorSexo(sexoRaw)
  if (!sexo) {
    return base
      .replace(/SAL[ÁA]RIO\s+MATERNIDADE/gi, 'SALÁRIO-MATERNIDADE')
      .replace(/\s+-\s+/g, ' – ')
  }
  const desejado = tipoAcaoSmPorSexo(sexo)
  if (/SAL[ÁA]RIO[-\s]?MATERNIDADE/i.test(base) && /SEGURAD/i.test(base)) {
    return desejado
  }
  return desejado
}

/** Default de atividade na timeline conforme sexo da parte autora. */
export function atividadeAgricultorPorSexo(sexoRaw?: string | null): string {
  const sexo = normalizarSexoParteAutora(sexoRaw)
  if (sexo === 'masculino') return 'Agricultor'
  if (sexo === 'feminino') return 'Agricultora'
  return 'Agricultor(a)'
}

/** Infere profissão a partir do texto da qualificação (pescadora, agricultora…). */
export function inferirAtividadeDeQualificacao(qualificacao?: string | null): string {
  const q = String(qualificacao || '')
  if (/pescadora\s+artesanal/i.test(q)) return 'Pescadora artesanal'
  if (/pescador\s+artesanal/i.test(q)) return 'Pescador artesanal'
  if (/pescadora/i.test(q)) return 'Pescadora artesanal'
  if (/pescador/i.test(q)) return 'Pescador artesanal'
  if (/extrativista/i.test(q)) return 'Extrativista'
  if (/agricultora/i.test(q)) return 'Agricultora'
  if (/agricultor/i.test(q)) return 'Agricultor'
  return ''
}

const ATIVIDADE_AGRICULTOR_RE = /^agricultor(?:a|\(a\))?$/i

/**
 * Flexiona Agricultor/Agricultora quando a atividade é genérica ou vazia.
 * Outras profissões (ex.: Pescador) são preservadas.
 */
export function flexionarAtividadeTimeline(
  atividadeRaw?: string | null,
  sexoRaw?: string | null,
): string {
  const fallback = atividadeAgricultorPorSexo(sexoRaw)
  const a = String(atividadeRaw || '').trim()
  if (!a || ATIVIDADE_AGRICULTOR_RE.test(a)) return fallback
  return a
}

/** Alinha atividade ao sexo conhecido ou ao subtítulo já canônico da peça. */
export function alinharAtividadeTimeline(
  atividadeRaw?: string | null,
  sexoRaw?: string | null,
  subtituloRaw?: string | null,
): string {
  const sexo =
    normalizarSexoParteAutora(sexoRaw) ||
    (() => {
      const sub = String(subtituloRaw || '')
      if (/\bAGRICULTORA\b/i.test(sub) || /\bSEGURADA ESPECIAL\b/i.test(sub)) {
        return 'feminino' as const
      }
      if (
        /\bSEGURADO ESPECIAL\b/i.test(sub) &&
        /\bAGRICULTOR\b/i.test(sub) &&
        !/\bAGRICULTORA\b/i.test(sub)
      ) {
        return 'masculino' as const
      }
      return '' as const
    })()
  return flexionarAtividadeTimeline(atividadeRaw, sexo || sexoRaw)
}

/**
 * Remove artefatos << >> / tags e deduplica título × subtítulo.
 * Funciona mesmo quando a IA cola o subtítulo (uma ou mais vezes) dentro de TITULO.
 * `sexoParteAutora` define o subtítulo fixo quando o bloco vem vazio ou inconsistente.
 */
export function normalizarTituloSubtitulo(
  tituloRaw: string,
  subtituloRaw: string,
  sexoParteAutora?: string | null,
  atividadeRaw?: string | null,
): { titulo: string; subtitulo: string } {
  const limpar = (s: string) =>
    stripMarcadoresSm(limparMarkdownResidual(s || ''))
      .replace(/<<\s*\/?\s*[A-Z0-9_]*\s*>>/gi, ' ')
      .replace(/<<\s*>>/g, ' ')
      .replace(/&lt;&lt;.*?&gt;&gt;/gi, ' ')
      .replace(/[<>]{1,}/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()

  let titulo = limpar(tituloRaw)
  let subtitulo = limpar(subtituloRaw)
  const atividade =
    atividadeRaw ||
    (() => {
      const sub = limpar(subtituloRaw)
      if (/pescador/i.test(sub)) return 'pescadora artesanal'
      if (/extrativista/i.test(sub)) return 'extrativista'
      return ''
    })()
  const desejado = subtituloSmPorSexoEAtividade(sexoParteAutora, atividade)
  const sexo = normalizarSexoParteAutora(sexoParteAutora)

  const parenRe = SUBTITULO_PAREN_RE
  const foundInTitle = titulo.match(parenRe)
  if (foundInTitle?.[0]) {
    if (!subtitulo) subtitulo = foundInTitle[0].replace(/\s+/g, ' ').trim()
    titulo = titulo.replace(parenRe, ' ').replace(/\s{2,}/g, ' ').trim()
  }

  // Também no subtítulo cru (IA pode colar título+subtítulo nos dois blocos)
  const foundInSub = subtitulo.match(parenRe)
  if (foundInSub?.[0]) {
    subtitulo = foundInSub[0].replace(/\s+/g, ' ').trim()
  }

  titulo = titulo
    .replace(
      /\bSEGURAD[OA](?:\(A\))?\s+ESPECIAL\s*[–—\-]\s*(?:AGRICULTOR(?:A|\(A\))?|PESCADOR(?:A|\(A\))?(?:\s+ARTESANAL)?|EXTRATIVISTA)\b/gi,
      ' ',
    )
    .replace(/\s{2,}/g, ' ')
    .trim()

  if (subtitulo) {
    const plain = subtitulo.replace(/[()]/g, '').trim()
    if (plain) {
      const esc = plain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      titulo = titulo
        .replace(new RegExp(`\\(?\\s*${esc}\\s*\\)?`, 'gi'), ' ')
        .replace(/\s{2,}/g, ' ')
        .trim()
      subtitulo = subtitulo
        .replace(new RegExp(`(\\(?\\s*${esc}\\s*\\)?)\\s*\\1+`, 'gi'), '$1')
        .replace(/\s{2,}/g, ' ')
        .trim()
    }
  }

  if (!titulo) titulo = TITULO_SM_PADRAO

  // Se sexo conhecido, força o subtítulo canônico (evita misturar agricultora em autor masculino)
  if (sexo) {
    subtitulo = desejado
  } else if (!subtitulo) {
    subtitulo = SUBTITULO_SM_NEUTRO
  }

  if (!/^\(/.test(subtitulo)) {
    subtitulo = `(${subtitulo.replace(/^\(+|\)+$/g, '')})`
  }

  subtitulo = subtitulo.replace(
    /(\(\s*SEGURAD[OA](?:\(A\))?\s+ESPECIAL\s*[–—\-]\s*(?:AGRICULTOR(?:A|\(A\))?|PESCADOR(?:A|\(A\))?(?:\s+ARTESANAL)?|EXTRATIVISTA)\s*\))\s*\1+/gi,
    '$1',
  )

  // Garante uma única ocorrência do subtítulo
  const once = subtitulo.match(parenRe)
  if (once?.[0]) subtitulo = once[0].replace(/\s+/g, ' ').trim()

  return { titulo, subtitulo }
}

function proximoMarcadorIndex(text: string, from: number): number {
  const re = /<<<[A-Z0-9_]+>>>/g
  re.lastIndex = from
  const m = re.exec(text)
  return m ? m.index : -1
}

/**
 * Extrai o miolo entre start e end. Se o fechamento faltar, para no
 * próximo marcador — nunca engole o resto do documento.
 */
function bloco(text: string, start: string, end: string): string {
  const startTag = start.startsWith('<<<') ? start : `<<<${start}>>>`
  const endTag = end.startsWith('<<<') ? end : `<<<${end}>>>`
  const a = text.indexOf(startTag)
  if (a === -1) return ''
  const after = a + startTag.length
  const b = text.indexOf(endTag, after)
  let limit = b === -1 ? text.length : b
  const next = proximoMarcadorIndex(text, after)
  if (next !== -1 && next < limit) limit = next
  return stripMarcadoresSm(text.slice(after, limit)).trim()
}

function parseMeta(raw: string): {
  tipoAcao: string
  juizoDigital: boolean
  prioridades: Prioridades
} {
  const tipoAcao =
    raw.match(/tipo_acao:\s*(.+)/i)?.[1]?.trim() || TIPO_ACAO_SM_NEUTRO
  const juizoDigital = !/juizo_digital:\s*false/i.test(raw)
  return {
    tipoAcao,
    juizoDigital,
    prioridades: {
      idoso: /prioridade_idoso:\s*true/i.test(raw),
      deficiente: /prioridade_deficiente:\s*true/i.test(raw),
      menor: /prioridade_menor:\s*true/i.test(raw),
    },
  }
}

/** Idade no quadro: "Não informada" faz sentido; demais opcionais vazios são omitidos. */
function quadroValorOmitivel(campo: string, valor: string): boolean {
  const v = valor.trim()
  if (!v) return true
  const ehIdade = /idade/i.test(campo)
  if (/^não\s+informad[oa]s?$/i.test(v) || /^n\/?a$/i.test(v) || /^—$|^-$/.test(v)) {
    return !ehIdade
  }
  if (/^não\s+consta$/i.test(v)) return false
  return false
}

/** Campos do quadro com nome/local digitado no formulário (caixa de título se vier minúsculo). */
const CAMPO_QUADRO_NOME_LOCAL_RE =
  /^(nome|criança|crianca|município|municipio|cidade|bairro|comunidade|povoado|endereço|endereco)\b/i

/**
 * Endereço/nome da qualificação em minúsculas OU CAIXA ALTA → caixa de título.
 * Só altera trechos uniformes (nome antes da 1ª vírgula e cada parte do
 * endereço após "domiciliado(a) na/no/em"); "nº", "s/n", CEP e "zona rural"
 * ficam como estão.
 */
export function normalizarCaixaQualificacao(texto: string): string {
  let s = normalizarNomeAberturaQualificacao(String(texto || ''))
  s = s.replace(
    /(domiciliad[oa]\s+(?:na|no|em)\s+)([^,]+(?:,\s*[^,]+){0,8}?)(?=\s*,\s*(?:por\s+interm[eé]dio|por\s+meio|representad|vem\b|neste\s+ato|por\s+seus?))/i,
    (_m, pre: string, end: string) => {
      const partes = end.split(/(,\s*)/)
      const out = partes.map((p) => {
        if (/^,\s*$/.test(p)) return p
        const t = p.trim()
        if (!t) return p
        if (/^CEP\b/i.test(t) || /^n[º°ª.]/i.test(t) || /^s\/n\.?$/i.test(t)) return p
        if (/^zona\s+(rural|urbana)$/i.test(t)) return p
        const novo = caixaTituloSeUniforme(t)
        return novo !== t ? p.replace(t, novo) : p
      })
      return pre + out.join('')
    },
  )
  return s
}

function parseQuadro(md: string): QuadroRow[] {
  const rows: QuadroRow[] = []
  for (const line of md.split('\n')) {
    const trimmed = line.trim()
    const m =
      trimmed.match(/^\|(.+?)\|(.+?)\|\s*$/) ||
      trimmed.match(/^\|(.+?)\|(.+?)\|?$/)
    if (m) {
      const campo = limparMarkdownResidual(m[1].trim())
      let valor = limparMarkdownResidual(m[2].trim())
      if (!campo || /^[-:]+$/.test(campo) || /^campo$/i.test(campo)) continue
      if (/^valor$/i.test(valor)) continue
      if (quadroValorOmitivel(campo, valor)) continue
      const pareceData =
        campoEhData(campo) ||
        /^\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}$/.test(valor) ||
        /^\d{4}-\d{2}-\d{2}/.test(valor)
      if (pareceData) valor = sanitizarDataPeticao(valor)
      if (CAMPO_QUADRO_NOME_LOCAL_RE.test(campo)) valor = caixaTituloSeUniforme(valor)
      rows.push({ campo, valor })
      continue
    }
  }
  return rows
}

/** Remove "portadora do RG …" / "RG não informado" quando RG vazio. */
export function limparRgNaQualificacao(texto: string): string {
  let s = String(texto || '')
  s = s.replace(
    /,?\s*(?:portador(?:a)?\s+do\s+)?RG\s*(?:n[º°o.]?\s*)?(?:não\s+informado|não\s+informada|n\/?a|—|-)?\s*(?:,|\s+SSP|\s+e\s+CPF|\s+CPF|$)/gi,
    (m) => {
      if (/não\s+informad|n\/?a|—|-?\s*$/i.test(m) || /RG\s*,/i.test(m) || /RG\s+e\s+CPF/i.test(m)) {
        if (/e\s+CPF/i.test(m)) return ', CPF'
        if (/SSP/i.test(m)) return ','
        return ','
      }
      return m
    },
  )
  s = s.replace(/,?\s*RG\s+não\s+informad[oa]\s*,?/gi, ',')
  s = s.replace(/,\s*,+/g, ',').replace(/\s{2,}/g, ' ').replace(/,\s*\./g, '.')
  return s.trim()
}

/** @deprecated use textoCitacaoInss() — mantido para imports acidentais. */
const CITACAO_INSS_NEUTRA = CITACAO_INSS_SEM_ENDERECO

/** Normaliza endereçamento JEF legado (Comarca / redação antiga). */
export function normalizarEnderecoJef(texto: string, subsecaoUf?: string): string {
  let s = String(texto || '').trim()
  const local = (subsecaoUf || '').trim()
  s = s.replace(
    /AO\s+JU[IÍ]ZO\s+FEDERAL\s+(?:DA\s+VARA\s+DO\s+)?JUIZADO\s+ESPECIAL\s+FEDERAL\s+DA\s+SUBSE[CÇ][AÃ]O\s+JUDICI[AÁ]RIA\s+(?:DA\s+)?COMARCA\s+DE\s+/gi,
    'AO JUÍZO DO JUIZADO ESPECIAL FEDERAL CÍVEL DA SUBSEÇÃO JUDICIÁRIA DE ',
  )
  if (/\[CIDADE\]|\[UF\]|\[Subse[cç][aã]o\]/i.test(s) && local) {
    s = s
      .replace(/\[CIDADE\]\s*\/\s*\[UF\]/gi, local)
      .replace(/\[Subse[cç][aã]o\]\s*\/\s*\[UF\]/gi, local)
  }
  return s
}

export type QualificacaoAberturaSmInput = {
  nome?: string | null
  nacionalidade?: string | null
  estadoCivil?: string | null
  profissao?: string | null
  dataNascimento?: string | null
  cpf?: string | null
  rg?: string | null
  enderecoRua?: string | null
  municipioUf?: string | null
  cep?: string | null
  sexoParteAutora?: string | null
  /** Campos de endereço do formulário (monta rua/município/CEP quando omitidos). */
  formEndereco?: Record<string, string>
}

/** Qualificação da abertura — template Fernando (SM rural). */
export function montarQualificacaoAberturaSm(
  input: QualificacaoAberturaSmInput,
): string {
  const sexo = normalizarSexoParteAutora(input.sexoParteAutora)
  const fem = sexo !== 'masculino'
  const nasc = fem ? 'nascida' : 'nascido'
  const inscr = fem ? 'inscrita' : 'inscrito'
  const port = fem ? 'portadora' : 'portador'
  const dom = fem ? 'domiciliada' : 'domiciliado'

  const nome = valorOuCompletar(input.nome, 'nome')
  const nacionalidade = valorOuCompletar(input.nacionalidade, 'nacionalidade')
  const estadoCivil = valorOuCompletar(input.estadoCivil, 'estado civil')
  const profissao = valorOuCompletar(input.profissao, 'profissão')
  const dataNasc = valorOuCompletar(input.dataNascimento, 'data de nascimento')
  const cpf = valorOuCompletar(input.cpf, 'CPF')
  const rg = valorOuCompletar(input.rg, 'RG')

  const form = input.formEndereco ?? {}
  const rua =
    String(input.enderecoRua || '').trim() ||
    formatarEnderecoRuaAutorPeticao(form) ||
    valorOuCompletar('', 'endereço')
  const municipioUf = valorOuCompletar(
    input.municipioUf || '',
    'município/UF',
  )
  const cepRaw = String(input.cep || form.autor_cep || form.cep || '').trim()
  const cep = cepRaw
    ? formatarCEP(cepRaw)
    : valorOuCompletar('', 'CEP')

  const nomeFmt = caixaTituloSeUniforme(nome)
  return (
    `${nomeFmt}, ${nacionalidade}, ${estadoCivil}, ${profissao}, ${nasc} em ${dataNasc}, ` +
    `${inscr} no CPF sob o nº ${cpf}, ${port} do RG nº ${rg}, residente e ${dom} em ${rua}, ` +
    `${municipioUf}, CEP ${cep}, por seus advogados, conforme procuração anexa, vem, ` +
    `respeitosamente, à presença de Vossa Excelência, propor a presente`
  )
}

function injetarBlocoQualificacao(text: string, corpo: string): string {
  const base = canonicalizarMarcadoresSm(text)
  const re = /<<<QUALIFICACAO>>>([\s\S]*?)<<<END_QUALIFICACAO>>>/i
  if (re.test(base)) {
    return base.replace(re, `<<<QUALIFICACAO>>>\n${corpo.trim()}\n<<<END_QUALIFICACAO>>>`)
  }
  if (base.includes('<<<SM_RURAL_V2>>>')) {
    return base.replace(
      '<<<SM_RURAL_V2>>>',
      `<<<SM_RURAL_V2>>>\n<<<QUALIFICACAO>>>\n${corpo.trim()}\n<<<END_QUALIFICACAO>>>`,
    )
  }
  return `${base.trim()}\n\n<<<QUALIFICACAO>>>\n${corpo.trim()}\n<<<END_QUALIFICACAO>>>\n`
}

function garantirTituloAberturaSm(
  text: string,
  sexoRaw?: string | null,
  atividadeRaw?: string | null,
): string {
  const base = canonicalizarMarcadoresSm(text)
  const titulo = TITULO_SM_PADRAO
  const subtitulo = subtituloSmPorSexoEAtividade(sexoRaw, atividadeRaw)
  const bloco = `<<<TITULO>>>\n${titulo}\n<<<SUBTITULO>>>\n${subtitulo}\n<<<END_TITULO>>>`
  const re = /<<<TITULO>>>[\s\S]*?<<<END_TITULO>>>/i
  if (re.test(base)) return base.replace(re, bloco)
  return base
}

/**
 * Redação de citação do INSS — sem inventar agência municipal.
 * Se `enderecoCitacao` estiver preenchido (configurações), usa Procuradoria
 * Federal Especializada + art. 17 da Lei 10.259/2001; senão, redação neutra.
 */
export function normalizarCitacaoInss(
  texto: string,
  enderecoCitacao?: string | null,
): string {
  const citacao = textoCitacaoInss(enderecoCitacao)
  let s = String(texto || '')
  s = s.replace(
    /a\s+ser\s+citad[oa]\s+na\s+Ag[eê]ncia\s+da\s+Previd[eê]ncia\s+Social\s+em\s+[^.,;\n]+/gi,
    citacao,
  )
  s = s.replace(
    /a\s+ser\s+citad[oa]\s+na\s+Ag[eê]ncia\s+do\s+INSS\s+(?:na\s+Comarca\s+de|em|de|na)\s+[^.,;\n]+/gi,
    citacao,
  )
  s = s.replace(
    /a\s+ser\s+citad[oa]\s+na\s+pessoa\s+de\s+seu\s+representante\s+legal[^.,;\n]*/gi,
    citacao,
  )
  s = s.replace(
    /Ag[eê]ncia\s+do\s+INSS\s+na\s+Comarca\s+de\s+[^.,;\n]+/gi,
    'Procuradoria Federal Especializada junto ao INSS',
  )
  s = s.replace(
    /Ag[eê]ncia\s+da\s+Previd[eê]ncia\s+Social\s+em\s+[^.,;\n]+/gi,
    'Procuradoria Federal Especializada junto ao INSS',
  )
  s = s.replace(
    /Ag[eê]ncia\s+do\s+INSS\s+(?:em|de|na)\s+[^.,;\n]+/gi,
    'Procuradoria Federal Especializada junto ao INSS',
  )
  void CITACAO_INSS_NEUTRA
  return s
}

/**
 * Garante que <<<ENDERECO>>> contenha a subseção do formulário.
 * Se o bloco não mencionar a subseção, substitui o conteúdo.
 */
export function garantirEnderecamentoSubsecao(
  text: string,
  opts: {
    subsecaoUf?: string | null
    municipio?: string | null
    uf?: string | null
  },
): string {
  const sub = String(opts.subsecaoUf || '').trim()
  const mun = String(opts.municipio || '').trim()
  const uf = String(opts.uf || '').trim()
  if (!sub && !mun) return text

  const res = resolverEnderecamentoJuizo(mun, uf, sub)
  const linha = res.texto.trim()
  const base = canonicalizarMarcadoresSm(text)
  const re = /<<<ENDERECO>>>([\s\S]*?)<<<END_ENDERECO>>>/i
  if (re.test(base)) {
    return base.replace(re, `<<<ENDERECO>>>\n${linha}\n<<<END_ENDERECO>>>`)
  }
  if (base.includes('<<<SM_RURAL_V2>>>')) {
    return base.replace(
      '<<<SM_RURAL_V2>>>',
      `<<<SM_RURAL_V2>>>\n<<<ENDERECO>>>\n${linha}\n<<<END_ENDERECO>>>`,
    )
  }
  return `${base.trim()}\n\n<<<ENDERECO>>>\n${linha}\n<<<END_ENDERECO>>>\n`
}

/** Aplica citação do INSS no bloco <<<EM_FACE>>> (e no texto geral). */
export function garantirCitacaoInssNeutra(
  text: string,
  enderecoCitacao?: string | null,
): string {
  const base = canonicalizarMarcadoresSm(text)
  const re = /<<<EM_FACE>>>([\s\S]*?)<<<END_EM_FACE>>>/i
  if (re.test(base)) {
    return base.replace(re, () => {
      return `<<<EM_FACE>>>\n${textoQualificacaoInssFixa(enderecoCitacao)}\n<<<END_EM_FACE>>>`
    })
  }
  return textoQualificacaoInssFixa(enderecoCitacao)
}

/**
 * Pós-processamento SM rural: força subseção do formulário no endereçamento,
 * citação neutra do INSS e endereço canônico na qualificação.
 * Chamar após a geração da IA, antes de PDF/DOCX.
 */
/** Opções de pós-processamento a partir do formulário SM rural. */
export function montarOptsPosProcessarSmRural(
  form: Record<string, string>,
  extra?: {
    provasFormulario?: readonly string[] | null
    enderecoCitacaoInss?: string | null
  },
): NonNullable<Parameters<typeof posProcessarPeticaoSmRural>[1]> {
  const ufAutor = String(
    form.autor_uf || form.uf || form.state || '',
  ).trim()
  const munAutor = String(
    form.autor_municipio || form.municipio || form.cidade || form.city || '',
  ).trim()
  const subsecao =
    formatarSubsecaoUf(
      String(form.subsecao_judiciaria || form.subsecao || ''),
      ufAutor,
    ) ||
    sugerirSubsecaoJudiciaria(munAutor, ufAutor) ||
    ''
  return {
    subsecaoUf: subsecao,
    enderecoAutor: formatarEnderecoAutorPeticao(form),
    municipioUf: formatarMunicipioUfAutor(form),
    ufAutor,
    bairroAutor: String(form.autor_bairro || form.bairro || ''),
    nomeAutora: String(form.nome || ''),
    nomeCrianca: String(form.nome_crianca || ''),
    municipioAutor: munAutor,
    nacionalidade: String(form.nacionalidade || ''),
    estadoCivil: String(form.estado_civil || form.estadoCivil || ''),
    profissao: String(
      form.profissao || form.profession || form.atividade || '',
    ),
    dataNascimento: String(form.data_nascimento || form.nascimento || ''),
    cpf: String(form.cpf || ''),
    rg: String(form.rg || ''),
    cepAutor: String(form.autor_cep || form.cep || ''),
    sexoParteAutora: String(form.sexo_parte_autora || form.sexo || ''),
    provasFormulario: extra?.provasFormulario,
    enderecoCitacaoInss: extra?.enderecoCitacaoInss,
    formEndereco: form,
  }
}

export function posProcessarPeticaoSmRural(
  text: string,
  opts?: {
    subsecaoUf?: string | null
    enderecoAutor?: string | null
    municipioUf?: string | null
    ufAutor?: string | null
    bairroAutor?: string | null
    /** Nomes/município como digitados no formulário; se vierem todo em minúsculas, vão para caixa de título. */
    nomeAutora?: string | null
    nomeCrianca?: string | null
    municipioAutor?: string | null
    nacionalidade?: string | null
    estadoCivil?: string | null
    profissao?: string | null
    dataNascimento?: string | null
    cpf?: string | null
    rg?: string | null
    cepAutor?: string | null
    sexoParteAutora?: string | null
    /** Provas marcadas no formulário — fonte de verdade da lista da seção IV. */
    provasFormulario?: readonly string[] | null
    /** Endereço de citação do INSS (configurações). Vazio → redação neutra. */
    enderecoCitacaoInss?: string | null
    /** Snapshot do formulário (endereço) para montar qualificação. */
    formEndereco?: Record<string, string>
  },
): string {
  let out = canonicalizarMarcadoresSm(text)
  for (const raw of [opts?.nomeAutora, opts?.nomeCrianca, opts?.municipioAutor]) {
    const v = String(raw || '').trim()
    if (v.length < 3 || !inteiramenteMinusculo(v)) continue
    const esc = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out = out.replace(new RegExp(`(?<![\\p{L}])${esc}(?![\\p{L}])`, 'gu'), caixaTitulo(v))
  }
  const sub = String(opts?.subsecaoUf || '').trim()
  const munAutor = String(opts?.municipioAutor || '').trim()
  const ufAutor =
    String(opts?.ufAutor || '').trim() ||
    (() => {
      const m = String(opts?.municipioUf || '').match(/\/([A-Z]{2})\s*$/)
      return m ? m[1] : ''
    })()
  if (sub || munAutor) {
    out = garantirEnderecamentoSubsecao(out, {
      subsecaoUf: sub,
      municipio: munAutor,
      uf: ufAutor,
    })
  }
  const nomeQual = String(opts?.nomeAutora || '').trim()
  if (nomeQual) {
    const qual = montarQualificacaoAberturaSm({
      nome: nomeQual,
      nacionalidade: opts?.nacionalidade,
      estadoCivil: opts?.estadoCivil,
      profissao: opts?.profissao,
      dataNascimento: opts?.dataNascimento,
      cpf: opts?.cpf,
      rg: opts?.rg,
      municipioUf: opts?.municipioUf,
      cep: opts?.cepAutor,
      sexoParteAutora: opts?.sexoParteAutora,
      formEndereco: opts?.formEndereco,
    })
    out = injetarBlocoQualificacao(out, qual)
    out = garantirTituloAberturaSm(out, opts?.sexoParteAutora, opts?.profissao)
  }
  out = garantirCitacaoInssNeutra(out, opts?.enderecoCitacaoInss)
  const end = String(opts?.enderecoAutor || '').trim()
  const munUf = String(opts?.municipioUf || '').trim()
  const bairro = String(opts?.bairroAutor || '').trim()
  if (end && !nomeQual) out = garantirEnderecoNaQualificacao(out, end)
  if (end && munUf) {
    out = simplificarMencoesEnderecoAposQualificacao(out, end, munUf, bairro)
  }
  out = normalizarCepEmTexto(out)
  out = normalizarProvasNoTexto(out, opts?.provasFormulario)
  return out
}

/**
 * Injeta o endereço canônico (montado no código) na qualificação,
 * substituindo o que a IA tenha reescrito.
 */
export function garantirEnderecoNaQualificacao(
  text: string,
  enderecoAutor: string,
): string {
  const end = String(enderecoAutor || '').trim()
  if (!end) return text
  const base = canonicalizarMarcadoresSm(text)
  const re = /<<<QUALIFICACAO>>>([\s\S]*?)<<<END_QUALIFICACAO>>>/i
  const m = base.match(re)
  if (!m) return base
  let corpo = String(m[1] || '').trim()
  const reDom =
    /((?:residente\s+e\s+)?domiciliad[oa]\s+na\s+)([^,]+(?:,\s*[^,]+){0,8}?)(?=\s*,\s*(?:por\s+interm[eé]dio|representad|vem,|\s*e\s+por|\s*vem\s))/i
  if (reDom.test(corpo)) {
    corpo = corpo.replace(reDom, `$1${end}`)
  } else if (!corpo.toLocaleLowerCase('pt-BR').includes(end.toLocaleLowerCase('pt-BR'))) {
    // Fallback: se não achar o padrão, anexa antes do "propor a presente"
    corpo = corpo.replace(
      /(propor\s+a\s+presente)\s*$/i,
      `residente e domiciliada na ${end}, vem, respeitosamente, à presença de Vossa Excelência, propor a presente`,
    )
  }
  corpo = normalizarCepEmTexto(corpo)
  return base.replace(re, `<<<QUALIFICACAO>>>\n${corpo}\n<<<END_QUALIFICACAO>>>`)
}

/**
 * Após a qualificação, troca endereços completos repetidos pelo município/UF.
 * Mantém a primeira ocorrência (na qualificação).
 */
export function simplificarMencoesEnderecoAposQualificacao(
  text: string,
  enderecoAutor: string,
  municipioUf: string,
  bairroOpcional?: string | null,
): string {
  const end = String(enderecoAutor || '').trim()
  const mun = String(municipioUf || '').trim()
  if (!end || !mun) return text
  const base = canonicalizarMarcadoresSm(text)
  const reQual = /<<<QUALIFICACAO>>>[\s\S]*?<<<END_QUALIFICACAO>>>/i
  const mQual = base.match(reQual)
  if (!mQual) return base
  const before = base.slice(0, (mQual.index || 0) + mQual[0].length)
  let after = base.slice((mQual.index || 0) + mQual[0].length)

  // Escapa o endereço completo para regex literal
  const esc = end.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  after = after.replace(new RegExp(esc, 'gi'), mun)

  const munEsc = mun.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const partes = end.split(',').map((p) => p.trim()).filter(Boolean)
  const extras = [bairroOpcional, ...partes]
    .map((p) => String(p || '').trim())
    .filter(Boolean)

  for (const p of extras) {
    if (/^n[º°o.]?\s*/i.test(p) || /^CEP\b/i.test(p) || /^zona\s+rural$/i.test(p)) continue
    if (chaveEnderecoComparavel(p) === chaveEnderecoComparavel(mun)) continue
    // Só compacta comunidade/povoado curtos (não o logradouro longo)
    if (p.length > 48) continue
    const escP = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    after = after.replace(
      new RegExp(`(?:(?:no|na|em|do|da)\\s+)?${escP}\\s*,\\s*${munEsc}`, 'gi'),
      mun,
    )
  }

  return before + after
}

/**
 * Extrai itens de prova como tópicos. Aceita ✓ / - / * / números / "Nome — expl".
 * Nunca devolve parágrafos corridos longos sem marcador (quebra por frase se preciso).
 */
function parseProvas(raw: string): string[] {
  const text = String(raw || '').trim()
  if (!text) return []

  // Preferência: linhas com marcador
  const porLinha = text
    .split(/\n+/)
    .map((l) =>
      l
        .replace(/^✓\s*/, '')
        .replace(/^[-*•]\s*/, '')
        .replace(/^\d+[.)]\s*/, '')
        .trim(),
    )
    .filter(Boolean)
    .filter((l) => !l.startsWith('<') && !/^#{1,6}\s/.test(l))
    .filter((l) => !/^das?\s+provas/i.test(l))

  if (porLinha.length >= 2) {
    return porLinha.map(normalizarItemProva).filter(Boolean)
  }

  // Fallback: vários ✓ no mesmo parágrafo
  const porCheck = text
    .split(/✓/)
    .map((p) => p.replace(/^[-*•]\s*/, '').trim())
    .filter(Boolean)
    .filter((l) => !l.startsWith('<'))

  if (porCheck.length >= 2) {
    return porCheck.map(normalizarItemProva).filter(Boolean)
  }

  // Último recurso: uma linha só ainda vira item único (se não for parágrafo enorme)
  if (porLinha.length === 1 && porLinha[0].length < 280) {
    return [normalizarItemProva(porLinha[0])].filter(Boolean)
  }
  return []
}

function normalizarItemProva(item: string): string {
  let s = item.replace(/\s+/g, ' ').trim()
  // Unifica travessões para o formato "Nome — explicação"
  s = s.replace(/\s+[–—\-]\s+/g, ' — ')
  return s
}

/**
 * Linha no padrão "Documento — explicação" (não parágrafo narrativo).
 * Linha iniciada por ✓ é sempre item. Sem ✓, o nome antes do primeiro
 * travessão precisa ser curto e sem ponto final de frase.
 */
function pareceLinhaProva(linha: string): boolean {
  const bruto = String(linha || '').trim()
  const comCheck = /^✓/.test(bruto)
  const s = bruto
    .replace(/^✓\s*/, '')
    .replace(/^[-*•]\s*/, '')
    .replace(/^\d+[.)]\s*/, '')
    .trim()
  if (s.length < 8) return false
  if (comCheck) return s.length <= 700
  if (s.length > 450) return false
  const m = s.match(/^(.+?)\s+[—–\-]\s+(.+)$/)
  if (!m) return false
  const nome = m[1].trim()
  if (nome.length < 4 || nome.length > 90) return false
  if (/[.;:!?]$/.test(nome) || /\.\s+[A-ZÁÉÍÓÚÀÃÕÂÊÔ]/.test(nome)) return false
  return true
}

/** Linha-título solta antes de uma lista de provas ("Provas juntadas:"). */
function pareceTituloListaProvas(linha: string): boolean {
  const s = String(linha || '').trim()
  return s.length < 80 && /\bprovas?\b/i.test(s) && (/:$/.test(s) || /^(das?\s+)?provas\b/i.test(s))
}

/**
 * Se a IA listou provas no fim de um trecho da III (padrão "Documento — explicação"),
 * remove da síntese e devolve os itens para a seção IV. Tolera linhas em branco
 * entre itens, itens longos e mais de um travessão.
 */
export function extrairProvasDoFimDaSintese(texto: string): {
  limpo: string
  provas: string[]
} {
  const raw = String(texto || '')
  if (!raw.trim()) return { limpo: raw, provas: [] }

  const lines = raw.split(/\n/)
  const collected: string[] = []
  let comCheck = 0
  let i = lines.length - 1
  while (i >= 0) {
    const t = lines[i].trim()
    if (!t) {
      i -= 1
      continue
    }
    if (pareceLinhaProva(t)) {
      if (/^✓/.test(t)) comCheck += 1
      collected.unshift(t)
      i -= 1
      continue
    }
    break
  }

  if (collected.length < 2 && comCheck < 1) return { limpo: raw, provas: [] }
  if (i >= 0 && pareceTituloListaProvas(lines[i])) i -= 1

  const keep = lines.slice(0, i + 1)
  while (keep.length && !keep[keep.length - 1].trim()) keep.pop()
  return {
    limpo: keep.join('\n').trim(),
    provas: collected
      .map((l) => normalizarItemProva(l.replace(/^✓\s*/, '').replace(/^[-*•]\s*/, '')))
      .filter(Boolean),
  }
}

/**
 * Itens de prova que ainda restam num trecho da III: qualquer linha com ✓ ou
 * duas ou mais linhas "Documento — explicação" seguidas no fim.
 */
function residuosProvasNaIII(texto: string): string[] {
  const lines = String(texto || '').split(/\n/).map((l) => l.trim()).filter(Boolean)
  const fim: string[] = []
  for (let i = lines.length - 1; i >= 0 && pareceLinhaProva(lines[i]); i -= 1) {
    fim.unshift(lines[i])
  }
  const comCheck = lines.filter((l) => /^✓/.test(l))
  return [...new Set([...comCheck, ...(fim.length >= 2 ? fim : [])])]
}

function mesclarProvas(base: string[], extras: string[]): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const p of [...base, ...extras]) {
    const n = normalizarItemProva(p)
    if (!n) continue
    const key = n.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(n)
  }
  return out
}

/** Chave comparável do nome do documento (sem acento, parênteses ou pontuação). */
function chaveNomeProva(s: string): string {
  return String(s || '')
    .split(/\s+[—–\-]\s+/)[0]
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/**
 * Mantém só as provas marcadas no formulário (fonte de verdade).
 * Itens da IA que casam com um marcado preservam a explicação; marcados sem
 * item correspondente entram só com o nome do formulário.
 */
export function filtrarProvasPeloFormulario(
  provas: string[],
  provasFormulario?: readonly string[] | null,
): string[] {
  const form = (provasFormulario || []).map((p) => String(p || '').trim()).filter(Boolean)
  if (!form.length) return provas
  const casa = (a: string, b: string) =>
    a === b || (Math.min(a.length, b.length) >= 10 && (a.startsWith(b) || b.startsWith(a)))
  const usados = new Set<number>()
  const out: string[] = []
  for (const item of provas) {
    const k = chaveNomeProva(item)
    const idx = form.findIndex((f, i) => !usados.has(i) && casa(k, chaveNomeProva(f)))
    if (idx === -1) continue
    usados.add(idx)
    out.push(item)
  }
  form.forEach((f, i) => {
    if (!usados.has(i)) out.push(normalizarItemProva(f))
  })
  return out
}

export type ItemProvaSm = {
  /** Nome do documento (antes do primeiro travessão). */
  nome: string
  /** Explicação (pode conter outros travessões). Vazio se a IA não explicou. */
  explicacao: string
  /** "Nome — explicação" pronto para texto corrido. */
  texto: string
}

/**
 * Estrutura única da lista de provas da seção IV — usada pelo PDF (caixas)
 * e pelo DOCX (tabela). Nenhum outro caminho monta essa lista.
 */
export function estruturarProvasSm(provas: readonly string[]): ItemProvaSm[] {
  const out: ItemProvaSm[] = []
  for (const raw of provas) {
    const s = normalizarItemProva(
      limparMarkdownResidual(stripMarcadoresSm(String(raw || '')))
        .replace(/^[-*•]\s*/, '')
        .replace(/^\d+[.)]\s*/, ''),
    )
    if (!s) continue
    const m = s.match(/^(.+?)\s+—\s+(.+)$/)
    const nome = (m ? m[1] : s).trim()
    const explicacao = (m ? m[2] : '').trim()
    out.push({ nome, explicacao, texto: explicacao ? `${nome} — ${explicacao}` : nome })
  }
  return out
}

/**
 * Resolve a lista de provas a partir do bloco IV e da III: itens deixados pela
 * IA no fim da III são removidos de lá e levados para a IV.
 */
function resolverProvasSm(opts: {
  ivRaw: string
  sinteseAntes: string
  sinteseDepois: string
  provasFormulario?: readonly string[] | null
}): { provas: string[]; sinteseAntes: string; sinteseDepois: string; movidas: number } {
  let provas = parseProvas(opts.ivRaw)
  let { sinteseAntes, sinteseDepois } = opts
  let movidas = 0
  for (const trecho of ['depois', 'antes'] as const) {
    const movido = extrairProvasDoFimDaSintese(trecho === 'depois' ? sinteseDepois : sinteseAntes)
    if (!movido.provas.length) continue
    movidas += movido.provas.length
    if (trecho === 'depois') sinteseDepois = movido.limpo
    else sinteseAntes = movido.limpo
    provas = mesclarProvas(provas, movido.provas)
  }
  provas = filtrarProvasPeloFormulario(provas, opts.provasFormulario)
  return { provas, sinteseAntes, sinteseDepois, movidas }
}

type SecoesSm = {
  meta: ReturnType<typeof parseMeta>
  endereco: string
  qualificacao: string
  titulo: string
  subtitulo: string
  emFace: string
  preliminaresRaw: string
  quadro: QuadroRow[]
  sinteseAntes: string
  timeline: TimelineData | null
  sinteseDepois: string
  provas: string[]
  provasMovidas: number
  provasFecho: string
  fundamentacao: string
  pedidos: string[]
  fechamento: string
  planilhaRaw: string
}

/** Leitura única das seções SM (usada por PDF, DOCX e validação). */
function lerSecoesSm(
  textoBruto: string,
  provasFormulario?: readonly string[] | null,
): SecoesSm | null {
  const canonical = canonicalizarMarcadoresSm(textoBruto)
  if (!isSmRuralStructured(canonical)) return null
  const text = limparTextoEntreMarcadores(canonical)

  let titulo = bloco(text, '<<<TITULO>>>', '<<<SUBTITULO>>>')
  const subtitulo = bloco(text, '<<<SUBTITULO>>>', '<<<END_TITULO>>>')
  if (!titulo) titulo = bloco(text, '<<<TITULO>>>', '<<<END_TITULO>>>')
  let timeline = parseTimeline(bloco(text, '<<<TIMELINE>>>', '<<<END_TIMELINE>>>'))
  if (!timeline) timeline = parseTimeline(extrairJsonTimeline(text) || '')

  const provasRes = resolverProvasSm({
    ivRaw: bloco(text, '<<<IV_PROVAS>>>', '<<<END_IV>>>'),
    sinteseAntes: removerJsonTimelineDoTexto(
      bloco(text, '<<<III_SINTESE_ANTES>>>', '<<<END_III_ANTES>>>'),
    ),
    sinteseDepois: removerJsonTimelineDoTexto(
      bloco(text, '<<<III_SINTESE_DEPOIS>>>', '<<<END_III_DEPOIS>>>'),
    ),
    provasFormulario,
  })

  return {
    meta: parseMeta(bloco(text, '<<<META>>>', '<<<END_META>>>')),
    endereco: bloco(text, '<<<ENDERECO>>>', '<<<END_ENDERECO>>>'),
    qualificacao: bloco(text, '<<<QUALIFICACAO>>>', '<<<END_QUALIFICACAO>>>'),
    titulo,
    subtitulo,
    emFace: bloco(text, '<<<EM_FACE>>>', '<<<END_EM_FACE>>>'),
    preliminaresRaw: bloco(text, '<<<I_PRELIMINARES>>>', '<<<END_I>>>'),
    quadro: parseQuadro(bloco(text, '<<<II_QUADRO>>>', '<<<END_II>>>')),
    sinteseAntes: provasRes.sinteseAntes,
    timeline,
    sinteseDepois: provasRes.sinteseDepois,
    provas: provasRes.provas,
    provasMovidas: provasRes.movidas,
    provasFecho: bloco(text, '<<<IV_FECHO>>>', '<<<END_IV_FECHO>>>'),
    fundamentacao: bloco(text, '<<<V_FUNDAMENTACAO>>>', '<<<END_V>>>'),
    pedidos: parsePedidos(bloco(text, '<<<VI_PEDIDOS>>>', '<<<END_VI>>>')),
    fechamento: bloco(text, '<<<FECHAMENTO>>>', '<<<END_FECHAMENTO>>>'),
    planilhaRaw: bloco(text, '<<<PLANILHA>>>', '<<<END_PLANILHA>>>'),
  }
}

/** Segmento [início do corpo, fim do corpo) de um marcador de abertura, até o próximo marcador. */
function segmentoAposMarcador(text: string, tag: string): { a: number; b: number } | null {
  const open = `<<<${tag}>>>`
  const i = text.indexOf(open)
  if (i === -1) return null
  const a = i + open.length
  const next = proximoMarcadorIndex(text, a)
  return { a, b: next === -1 ? text.length : next }
}

/**
 * Reescreve o texto salvo com a lista de provas canônica: tira os itens do fim
 * da III, grava cada prova como linha "✓ Nome — explicação" dentro de
 * <<<IV_PROVAS>>>…<<<END_IV>>> e filtra pelas provas marcadas no formulário.
 */
export function normalizarProvasNoTexto(
  text: string,
  provasFormulario?: readonly string[] | null,
): string {
  let out = canonicalizarMarcadoresSm(text)
  if (!isSmRuralStructured(out)) return out

  const extras: string[] = []
  for (const tag of ['III_SINTESE_DEPOIS', 'III_SINTESE_ANTES']) {
    const seg = segmentoAposMarcador(out, tag)
    if (!seg) continue
    const corpo = out.slice(seg.a, seg.b)
    const movido = extrairProvasDoFimDaSintese(corpo)
    if (!movido.provas.length) continue
    extras.push(...movido.provas)
    out = `${out.slice(0, seg.a)}\n${movido.limpo}\n${out.slice(seg.b)}`
  }

  const depois = segmentoAposMarcador(out, 'III_SINTESE_DEPOIS')
  if (depois && !out.startsWith('<<<END_III_DEPOIS>>>', depois.b)) {
    out = `${out.slice(0, depois.b)}<<<END_III_DEPOIS>>>\n${out.slice(depois.b)}`
  }

  const segIv = segmentoAposMarcador(out, 'IV_PROVAS')
  const ivRaw = segIv ? limparTextoEntreMarcadores(out.slice(segIv.a, segIv.b)) : ''
  const provas = filtrarProvasPeloFormulario(
    mesclarProvas(parseProvas(ivRaw), extras),
    provasFormulario,
  )
  if (!provas.length) return out

  const lista = estruturarProvasSm(provas).map((p) => `✓ ${p.texto}`).join('\n')
  if (segIv) {
    const fechado = out.startsWith('<<<END_IV>>>', segIv.b)
    return `${out.slice(0, segIv.a)}\n${lista}\n${fechado ? '' : '<<<END_IV>>>\n'}${out.slice(segIv.b)}`
  }
  const novoBloco = `<<<IV_PROVAS>>>\n${lista}\n<<<END_IV>>>\n\n`
  const ancora = ['<<<IV_FECHO>>>', '<<<V_FUNDAMENTACAO>>>']
    .map((t) => out.indexOf(t))
    .find((i) => i !== -1)
  return ancora === undefined ? out : `${out.slice(0, ancora)}${novoBloco}${out.slice(ancora)}`
}

export const ERRO_PROVAS_SM =
  'A lista de provas (seção IV) não pôde ser estruturada a partir do texto gerado. Gere a petição novamente.'

/**
 * Valida a lista de provas antes de gerar qualquer formato. Faz a mesma
 * recuperação automática do PDF/DOCX; só reprova se ainda restar problema.
 */
export function diagnosticarProvasSm(text: string): {
  ok: boolean
  provas: string[]
  movidas: number
  residuosIII: string[]
  motivo?: string
} {
  const s = lerSecoesSm(String(text || ''))
  if (!s) return { ok: false, provas: [], movidas: 0, residuosIII: [], motivo: 'sem marcadores SM' }
  const residuosIII = [
    ...residuosProvasNaIII(s.sinteseAntes),
    ...residuosProvasNaIII(s.sinteseDepois),
  ]
  const semLista = s.provas.length < 1
  if (!semLista && residuosIII.length === 0) {
    return { ok: true, provas: s.provas, movidas: s.provasMovidas, residuosIII }
  }
  return {
    ok: false,
    provas: s.provas,
    movidas: s.provasMovidas,
    residuosIII,
    motivo: semLista
      ? 'seção IV sem lista estruturada de provas'
      : 'linhas "Documento — explicação" restantes no fim da seção III',
  }
}

/** Data de nascimento da criança no quadro sinóptico (dd/mm/aaaa ou ISO). */
function dataNascimentoDoQuadro(quadro: QuadroRow[]): string | null {
  const crianca = quadro.find((r) =>
    /nascimento\s+da\s+crian|parto/i.test(r.campo) ||
    (/^data\s+de\s+nascimento$/i.test(r.campo.trim()) &&
      !/autor/i.test(r.campo)),
  )
  if (crianca?.valor?.trim()) return crianca.valor.trim()
  // Fallback: "Data de Nascimento" genérica (não "… da autora")
  const generica = quadro.find(
    (r) =>
      /data\s+de\s+nascimento/i.test(r.campo) && !/autor/i.test(r.campo),
  )
  return generica?.valor?.trim() || null
}

function parsePedidos(raw: string): string[] {
  const items: string[] = []
  // Ordem: números romanos mais longos primeiro (viii antes de v, etc.)
  const re = /(?:^|\n)\s*((?:viii|vii|vi|iv|ix|iii|ii|v|i|x)+)\.\s+/gi
  const matches: { num: string; bodyStart: number; start: number }[] = []
  let match: RegExpExecArray | null
  while ((match = re.exec(raw)) !== null) {
    matches.push({
      num: match[1].toLowerCase(),
      start: match.index,
      bodyStart: match.index + match[0].length,
    })
  }
  for (let i = 0; i < matches.length; i++) {
    const end = i + 1 < matches.length ? matches[i + 1].start : raw.length
    const body = raw.slice(matches[i].bodyStart, end).trim()
    if (body) items.push(`${matches[i].num}. ${body}`)
  }
  return items
}

function recortarObjetoJson(s: string, from: number): string | null {
  let depth = 0
  let inStr = false
  let esc = false
  for (let i = from; i < s.length; i++) {
    const ch = s[i]
    if (inStr) {
      if (esc) {
        esc = false
        continue
      }
      if (ch === '\\') {
        esc = true
        continue
      }
      if (ch === '"') inStr = false
      continue
    }
    if (ch === '"') {
      inStr = true
      continue
    }
    if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) return s.slice(from, i + 1)
    }
  }
  return null
}

/** Isola o primeiro objeto JSON (com "eventos" se houver) de um bloco misto. */
export function extrairJsonTimeline(raw: string): string | null {
  const cleaned = String(raw || '').replace(/```(?:json)?/gi, '')
  const ev = cleaned.search(/"eventos"\s*:/)
  const from = ev >= 0 ? cleaned.lastIndexOf('{', ev) : cleaned.indexOf('{')
  if (from < 0) return null
  return recortarObjetoJson(cleaned, from)
}

export function removerJsonTimelineDoTexto(s: string): string {
  const json = extrairJsonTimeline(s)
  if (!json) return s
  return s.replace(json, '').replace(/\n{3,}/g, '\n\n').trim()
}

function parseTimeline(raw: string): TimelineData | null {
  const jsonStr = extrairJsonTimeline(raw) || String(raw || '').trim()
  try {
    const json = JSON.parse(jsonStr)
    if (!json || !Array.isArray(json.eventos)) return null
    const estiloRaw = String(json.estilo || 'horizontal').toLowerCase()
    const estilo: TimelineEstilo =
      estiloRaw === 'vertical' || estiloRaw === 'none' ? estiloRaw : 'horizontal'
    return {
      nome: String(json.nome || 'AUTORA'),
      atividade: String(json.atividade || 'Agricultor(a)'),
      local: String(json.local || ''),
      estilo,
      eventos: json.eventos.map((e: TimelineEvento) => {
        const dataRaw = String(e?.data || '').trim()
        const data =
          !dataRaw
            ? '—'
            : !/\d/.test(dataRaw)
              ? dataRaw
              : sanitizarDataPeticao(dataRaw)
        return {
          data,
          titulo: String(e?.titulo || ''),
          detalhe: String(e?.detalhe || ''),
        }
      }),
      ...(json.sexoCrianca ? { sexoCrianca: String(json.sexoCrianca) } : {}),
    }
  } catch {
    return null
  }
}

/** Rótulo do evento de nascimento conforme o sexo da criança (nunca "do(a) filho(a)"). */
export function tituloNascimentoCrianca(sexoCriancaRaw?: string | null): string {
  const sexo = normalizarSexoParteAutora(sexoCriancaRaw)
  if (sexo === 'masculino') return 'Nascimento do filho'
  if (sexo === 'feminino') return 'Nascimento da filha'
  return 'Nascimento da criança'
}

function manterCaixaInicial(orig: string, novo: string): string {
  const c = orig.charAt(0)
  return c && c === c.toLocaleUpperCase('pt-BR') && c !== c.toLocaleLowerCase('pt-BR')
    ? novo.charAt(0).toLocaleUpperCase('pt-BR') + novo.slice(1)
    : novo
}

/** Troca formas "(a)" referentes à criança pela forma flexionada. */
export function flexionarGeneroCriancaTexto(
  texto: string,
  sexoCriancaRaw?: string | null,
): string {
  const sexo = normalizarSexoParteAutora(sexoCriancaRaw)
  const M = sexo === 'masculino'
  const F = sexo === 'feminino'
  return String(texto || '')
    .replace(/\b(d|n)o\(a\)\s+filho\(a\)/gi, (m, p: string) =>
      manterCaixaInicial(m, `${p.toLowerCase()}${M ? 'o filho' : F ? 'a filha' : 'a criança'}`),
    )
    .replace(/\bo\(a\)\s+filho\(a\)/gi, (m) =>
      manterCaixaInicial(m, M ? 'o filho' : F ? 'a filha' : 'a criança'),
    )
    .replace(/\bfilho\(a\)/gi, (m) => manterCaixaInicial(m, M ? 'filho' : F ? 'filha' : 'criança'))
    .replace(/\bnascido\(a\)/gi, (m) =>
      M || F ? manterCaixaInicial(m, M ? 'nascido' : 'nascida') : m,
    )
}

/**
 * Infere o sexo da criança pelo texto já flexionado pela IA (síntese, provas, quadro):
 * só "filho/nascido" → masculino; só "filha/nascida" → feminino; senão indefinido.
 */
export function inferirSexoCriancaDoTexto(texto: string): 'masculino' | 'feminino' | '' {
  const s = String(texto || '')
  const masc = (s.match(/\b(?:filho|nascido)\b(?!\s*\()/gi) || []).length
  const fem = (s.match(/\b(?:filha|nascida)\b(?!\s*\()/gi) || []).length
  if (masc > 0 && fem === 0) return 'masculino'
  if (fem > 0 && masc === 0) return 'feminino'
  return ''
}

function textoInferenciaSexoCrianca(
  sinteseAntes: string,
  sinteseDepois: string,
  provas: string[],
  quadro: QuadroRow[],
): string {
  return [
    sinteseAntes,
    sinteseDepois,
    ...provas,
    ...quadro.map((r) => `${r.campo} ${r.valor}`),
  ].join('\n')
}

/** Normaliza a timeline para render (PDF, PNG do DOCX e tabela de reserva). */
function prepararTimelineRender(
  timeline: TimelineData,
  textoInferencia: string,
): TimelineData {
  const sexo =
    normalizarSexoParteAutora(timeline.sexoCrianca) || inferirSexoCriancaDoTexto(textoInferencia)
  return {
    ...timeline,
    nome: caixaTituloSeMinusculo(timeline.nome),
    local: caixaTituloSeMinusculo(timeline.local),
    eventos: timeline.eventos.map((ev) => ({
      ...ev,
      titulo: flexionarGeneroCriancaTexto(ev.titulo, sexo),
      detalhe: flexionarGeneroCriancaTexto(ev.detalhe || '', sexo).replace(
        /^(Criança:\s*)(.+)$/i,
        (_m, pre: string, nome: string) => `${pre}${caixaTituloSeMinusculo(nome)}`,
      ),
    })),
  }
}

/**
 * Sugere eventos só a partir de dados informados no formulário (nada presumido:
 * sem "infância/juventude", sem data de ajuizamento, sem eventos genéricos).
 */
export function sugerirEventosTimeline(
  form: Record<string, string>,
): TimelineEvento[] {
  const evs: TimelineEvento[] = []
  const periodo = (form.periodo_segurado || '').trim()
  if (periodo) {
    const inicio = periodo.match(/\b(\d{1,2}\/\d{1,2}\/\d{4}|\d{1,2}\/\d{4}|(?:19|20)\d{2})\b/)?.[1]
    evs.push({
      data: inicio
        ? /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(inicio)
          ? sanitizarDataPeticao(inicio, inicio)
          : inicio
        : periodo.slice(0, 40),
      titulo: 'Início da atividade rural',
      detalhe: inicio ? periodo.slice(0, 80) : '',
    })
  }
  if ((form.data_nascimento_crianca || '').trim()) {
    evs.push({
      data: sanitizarDataPeticao(form.data_nascimento_crianca.trim()),
      titulo: tituloNascimentoCrianca(form.sexo_crianca),
      detalhe: form.nome_crianca
        ? `Criança: ${caixaTituloSeMinusculo(form.nome_crianca.trim())}`
        : '',
    })
  }
  if ((form.data_requerimento || '').trim()) {
    evs.push({
      data: sanitizarDataPeticao(form.data_requerimento.trim()),
      titulo: 'Requerimento administrativo',
      detalhe: form.nb ? `NB ${form.nb}` : 'Pedido de salário-maternidade',
    })
  }
  if ((form.data_indeferimento || '').trim()) {
    evs.push({
      data: sanitizarDataPeticao(form.data_indeferimento.trim()),
      titulo: 'Indeferimento pelo INSS',
      detalhe: (form.motivo_inss || '').trim().slice(0, 80),
    })
  }
  // Recurso só na timeline se houve_recurso=sim (ou protocolo/data preenchidos)
  {
    const houveRaw = String(form.houve_recurso || '')
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .trim()
    const proto = String(
      form.protocolo_recurso || form.numero_recurso || '',
    ).trim()
    const dataRec = String(
      form.data_recurso || form.data_recurso_administrativo || '',
    ).trim()
    const houve =
      /^(sim|s|true|1|yes)$/.test(houveRaw) ||
      (!/^(nao|n|false|0|no)$/.test(houveRaw) && Boolean(proto || dataRec))
    if (houve && (dataRec || proto)) {
      evs.push({
        data: dataRec ? sanitizarDataPeticao(dataRec) : '—',
        titulo: 'Recurso administrativo',
        detalhe: [proto ? `Protocolo ${proto}` : '', (form.motivo_inss || '').trim().slice(0, 60)]
          .filter(Boolean)
          .join(' — '),
      })
    }
  }
  return evs
}

export function montarTimelineDataPadrao(
  form: Record<string, string>,
  estilo: TimelineEstilo = 'horizontal',
): TimelineData {
  const cidade = caixaTitulo(
    (form.autor_municipio || form.municipio || form.cidade || form.city || '').trim(),
  )
  const uf = (
    form.autor_uf ||
    form.estado ||
    form.uf ||
    form.state ||
    ''
  )
    .trim()
    .toUpperCase()
  let local = [cidade, uf].filter(Boolean).join('/')
  if (!local && (form.endereco || '').trim()) {
    // Extrai "Cidade/UF" do final do endereço formatado, se houver
    const m = form.endereco.match(/([A-Za-zÀ-ú\s]+)\s*\/\s*([A-Z]{2})\s*$/)
    if (m) local = `${m[1].trim()}/${m[2]}`
  }
  const sexo =
    form.sexo_parte_autora || form.sexo_autor || form.sexo || ''
  const atividadeRaw =
    form.atividade || form.ocupacao || form.profession || form.profissao || ''
  const sexoCrianca = normalizarSexoParteAutora(form.sexo_crianca)
  return {
    nome: caixaTituloSeMinusculo((form.nome || 'AUTORA').trim()) || 'AUTORA',
    atividade: flexionarAtividadeTimeline(atividadeRaw, sexo),
    local,
    estilo,
    eventos: sugerirEventosTimeline(form),
    ...(sexoCrianca ? { sexoCrianca } : {}),
  }
}

/** Substitui (ou anexa) o bloco <<<TIMELINE>>> no texto gerado pela IA. */
export function injetarTimelineNoTexto(text: string, data: TimelineData): string {
  const base = canonicalizarMarcadoresSm(text)
  const json = JSON.stringify(
    {
      nome: data.nome,
      atividade: data.atividade,
      local: data.local,
      estilo: data.estilo || 'horizontal',
      eventos: data.eventos,
      ...(data.sexoCrianca ? { sexoCrianca: data.sexoCrianca } : {}),
    },
    null,
    2,
  )
  const blocoTl = `<<<TIMELINE>>>\n${json}\n<<<END_TIMELINE>>>`
  if (/<<<TIMELINE>>>[\s\S]*?<<<END_TIMELINE>>>/.test(base)) {
    return base.replace(/<<<TIMELINE>>>[\s\S]*?<<<END_TIMELINE>>>/, blocoTl)
  }
  if (base.includes('<<<III_SINTESE_DEPOIS>>>')) {
    return base.replace('<<<III_SINTESE_DEPOIS>>>', `${blocoTl}\n\n<<<III_SINTESE_DEPOIS>>>`)
  }
  return `${base.trim()}\n\n${blocoTl}\n`
}

function normalizarEspacos(s: string): string {
  return String(s || '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+\n/g, '\n')
    .replace(/\n\s+/g, '\n')
    .trim()
}

function parasHtml(raw: string, extraClass = '', nomeCliente?: string | null): string {
  const cls = extraClass ? `sm-para ${extraClass}` : 'sm-para'
  return limparMarkdownResidual(stripMarcadoresSm(raw))
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const limpo = normalizarEspacos(
        normalizarCaixaAltaEmBloco(limparMarkdownResidual(p)),
      )
      const comDatas = limpo
        .replace(/(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/g, (piece) =>
          sanitizarDataPeticao(piece),
        )
        .replace(/(\d{4})-(\d{2})-(\d{2})/g, (piece) => sanitizarDataPeticao(piece))
      const inner = htmlComNegritoNomeInss(comDatas, escapar, nomeCliente).replace(
        /\n/g,
        '<br/>',
      )
      return `<p class="${cls}" data-pdf-block="1" style="word-wrap:break-word;overflow-wrap:break-word;max-width:100%;white-space:normal;">${inner}</p>`
    })
    .join('')
}

const TL_LINE_H = 14
const TL_BAND_LINES = 4 // data + título(1–2) + descrição
const TL_BAND_H = TL_LINE_H * TL_BAND_LINES
const TL_GAP_LINE = 18 // espaço entre eixo e bloco de rótulos

/** Trunca texto da timeline com reticências. */
function truncarLabelTimeline(s: string, max = 60): string {
  const t = String(s || '').replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  return `${t.slice(0, Math.max(1, max - 1)).trimEnd()}…`
}

/** Quebra título em até 2 linhas (aprox. por caracteres / largura do bloco). */
function linhasSvgRotulo(texto: string, maxCharsLinha: number): string[] {
  const t = truncarLabelTimeline(texto, maxCharsLinha * 2)
  if (t.length <= maxCharsLinha) return [t]
  const mid = Math.min(maxCharsLinha, t.length)
  let breakAt = t.lastIndexOf(' ', mid)
  if (breakAt < maxCharsLinha * 0.35) breakAt = mid
  const l1 = t.slice(0, breakAt).trim()
  const l2 = truncarLabelTimeline(t.slice(breakAt).trim(), maxCharsLinha)
  return l2 ? [l1, l2] : [l1]
}

/**
 * Layout fixo dos rótulos: y incremental a partir do topo do bloco.
 * Ímpares (1-based) acima; pares abaixo. Sem centralização vertical.
 */
export function layoutTimelineLabels(
  n: number,
  w = 720,
): {
  w: number
  h: number
  padX: number
  lineY: number
  usable: number
  blocoW: number
  step: number
  maxChars: number
  labels: Omit<TimelineLabelLayout, 'dataY' | 'titleYs' | 'detailY' | 'blocoTop' | 'blocoBottom'>[]
} {
  const padX = n >= 6 ? 48 : n >= 5 ? 60 : 80
  const headerH = 34
  const footerPad = 16
  // 3 linhas acima + eixo + 3 linhas abaixo (+ folga p/ 4ª linha do título)
  const h = headerH + TL_BAND_H + TL_GAP_LINE + 28 + TL_GAP_LINE + TL_BAND_H + footerPad
  const lineY = headerH + TL_BAND_H + TL_GAP_LINE + 14
  const usable = w - padX * 2
  const blocoW = n > 0 ? Math.max(48, usable / n - 12) : usable
  const step = n > 1 ? usable / (n - 1) : 0
  const maxChars = Math.max(10, Math.floor(blocoW / 6.5))

  const labels = Array.from({ length: Math.max(n, 1) }, (_, i) => {
    const x = padX + i * step
    const above = i % 2 === 0 // marco 1,3,5… acima
    return { i, x, above, blocoW }
  })

  return { w, h, padX, lineY, usable, blocoW, step, maxChars, labels }
}

/**
 * Calcula Y absolutos de cada linha do rótulo (empilhados, line-height fixo).
 * titleLines: 1 ou 2; hasDetail: se há descrição.
 */
export function computarYsMarco(opts: {
  lineY: number
  above: boolean
  titleLines: number
  hasDetail: boolean
}): Pick<TimelineLabelLayout, 'dataY' | 'titleYs' | 'detailY' | 'blocoTop' | 'blocoBottom'> {
  const nTitle = Math.min(2, Math.max(1, opts.titleLines))
  const lineCount = 1 + nTitle + (opts.hasDetail ? 1 : 0)
  const blockH = lineCount * TL_LINE_H

  let y0: number
  if (opts.above) {
    y0 = opts.lineY - TL_GAP_LINE - blockH + TL_LINE_H
  } else {
    y0 = opts.lineY + TL_GAP_LINE + TL_LINE_H
  }

  const dataY = y0
  const titleYs: number[] = []
  for (let t = 0; t < nTitle; t++) {
    titleYs.push(y0 + (1 + t) * TL_LINE_H)
  }
  const detailY = opts.hasDetail ? y0 + (1 + nTitle) * TL_LINE_H : null
  return {
    dataY,
    titleYs,
    detailY,
    blocoTop: y0 - TL_LINE_H + 2,
    blocoBottom: (detailY ?? titleYs[titleYs.length - 1] ?? dataY) + 2,
  }
}

/** Valida que rótulos do mesmo lado não se sobrepõem (y e x). */
export function timelineLabelsSemOverlap(
  layouts: TimelineLabelLayout[],
): { ok: boolean; motivo?: string } {
  for (const a of layouts) {
    for (const y of [a.dataY, ...a.titleYs, a.detailY].filter((v): v is number => v != null)) {
      // y deve ser múltiplo aproximado da progressão (tolerância 0.01)
      if (!Number.isFinite(y)) return { ok: false, motivo: `y inválido no marco ${a.i + 1}` }
    }
    // linhas internas com dy == TL_LINE_H
    const ys = [a.dataY, ...a.titleYs, ...(a.detailY != null ? [a.detailY] : [])]
    for (let k = 1; k < ys.length; k++) {
      if (Math.abs(ys[k] - ys[k - 1] - TL_LINE_H) > 0.01) {
        return {
          ok: false,
          motivo: `marco ${a.i + 1}: dy != ${TL_LINE_H}px entre linhas`,
        }
      }
    }
  }

  for (let i = 0; i < layouts.length; i++) {
    for (let j = i + 1; j < layouts.length; j++) {
      const a = layouts[i]
      const b = layouts[j]
      if (a.above !== b.above) continue
      const ax0 = a.x - a.blocoW / 2
      const ax1 = a.x + a.blocoW / 2
      const bx0 = b.x - b.blocoW / 2
      const bx1 = b.x + b.blocoW / 2
      const overlapX = ax0 < bx1 && bx0 < ax1
      const overlapY = a.blocoTop < b.blocoBottom && b.blocoTop < a.blocoBottom
      if (overlapX && overlapY) {
        return {
          ok: false,
          motivo: `overlap marcos ${a.i + 1} e ${b.i + 1} no mesmo lado`,
        }
      }
    }
  }
  return { ok: true }
}

/** Monta layouts completos para N eventos (teste / render). */
export function montarLayoutsTimeline(
  eventos: TimelineEvento[],
  w = 720,
): { meta: ReturnType<typeof layoutTimelineLabels>; layouts: TimelineLabelLayout[] } {
  const n = Math.max(eventos.length, 1)
  const meta = layoutTimelineLabels(n, w)
  const layouts: TimelineLabelLayout[] = meta.labels.map((lab, i) => {
    const ev = eventos[i] || { data: '—', titulo: '—', detalhe: '' }
    const tituloLinhas = linhasSvgRotulo(ev.titulo || '', meta.maxChars)
    const hasDetail = Boolean((ev.detalhe || '').trim())
    const ys = computarYsMarco({
      lineY: meta.lineY,
      above: lab.above,
      titleLines: tituloLinhas.length,
      hasDetail,
    })
    return { ...lab, ...ys }
  })
  return { meta, layouts }
}

/** SVG da linha do tempo horizontal — pontos numerados (modelo Custódio). */
export function renderTimelineSvg(data: TimelineData): string {
  const w = 720
  const events = data.eventos.length
    ? data.eventos
    : [{ data: '—', titulo: 'Sem eventos', detalhe: '' }]
  const { meta, layouts } = montarLayoutsTimeline(events, w)
  const { h, padX, lineY, maxChars } = meta
  const n = events.length
  const muitos = n >= 6

  const title = `LINHA DO TEMPO — ${data.nome.toUpperCase()} | ${data.atividade}${data.local ? ` • ${data.local}` : ''}`
  const dataSize = muitos ? 8 : 9
  const labelSize = muitos ? 9 : 10
  const detailSize = muitos ? 7.5 : 8.5
  const titleSize = muitos ? 9 : 10

  let nodes = ''
  events.forEach((ev, i) => {
    const lay = layouts[i]
    const x = lay.x
    const cy = lineY
    const isFirst = i === 0
    const isLast = i === n - 1 && n > 1
    const labelAnchor = isFirst ? 'start' : isLast ? 'end' : 'middle'
    const labelX = isFirst ? x - 4 : isLast ? x + 4 : x

    const tituloLinhas = linhasSvgRotulo(ev.titulo || '', maxChars)
    const detalheTxt = ev.detalhe
      ? truncarLabelTimeline(ev.detalhe, Math.max(18, Math.floor(maxChars * 1.4)))
      : ''

    const tituloTspans = tituloLinhas
      .map((ln, li) => {
        const y = lay.titleYs[li] ?? lay.titleYs[0]
        return `<tspan x="${labelX}" y="${y}">${escapar(ln)}</tspan>`
      })
      .join('')

    nodes += `
      <circle cx="${x}" cy="${cy}" r="${muitos ? 12 : 14}" fill="#0A2540" stroke="#D4AF37" stroke-width="2"/>
      <text x="${x}" y="${cy + 4}" text-anchor="middle" fill="#fff" font-size="${muitos ? 10 : 11}" font-family="Arial,sans-serif" font-weight="700">${i + 1}</text>
      <text x="${labelX}" y="${lay.dataY}" text-anchor="${labelAnchor}" fill="#555" font-size="${dataSize}" font-family="Arial,sans-serif">${escapar(truncarLabelTimeline(ev.data, 28))}</text>
      <text text-anchor="${labelAnchor}" fill="#0A2540" font-size="${labelSize}" font-family="Arial,sans-serif" font-weight="700">${tituloTspans}</text>
      ${
        detalheTxt && lay.detailY != null
          ? `<text x="${labelX}" y="${lay.detailY}" text-anchor="${labelAnchor}" fill="#666" font-size="${detailSize}" font-family="Arial,sans-serif">${escapar(detalheTxt)}</text>`
          : ''
      }
    `
  })

  return `
    <div class="sm-timeline keep-together" data-pdf-block="atomic" data-pdf-nome="linha do tempo" style="page-break-inside:avoid;break-inside:avoid;overflow:visible;overflow-x:visible;width:100%;box-sizing:border-box;">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="${h}" overflow="visible" style="overflow:visible;" role="img" aria-label="${escapar(title)}">
        <rect x="0" y="0" width="${w}" height="${h}" rx="12" ry="12" fill="#EEF1F5" stroke="#D0D7E2"/>
        <text x="16" y="24" fill="#0A2540" font-size="${titleSize + 2}" font-family="Arial,sans-serif" font-weight="700">${escapar(truncarLabelTimeline(title, 90))}</text>
        <line x1="${padX}" y1="${lineY}" x2="${w - padX}" y2="${lineY}" stroke="#0A2540" stroke-width="2.5"/>
        ${nodes}
      </svg>
    </div>
  `
}

/** Lista cronológica vertical (mais simples de renderizar no PDF). */
export function renderTimelineVertical(data: TimelineData): string {
  const title = `LINHA DO TEMPO — ${data.nome.toUpperCase()} | ${data.atividade}${data.local ? ` • ${data.local}` : ''}`
  const items = (data.eventos.length ? data.eventos : [{ data: '—', titulo: 'Sem eventos', detalhe: '' }])
    .map(
      (ev, i) => `
      <tr>
        <td class="sm-tl-num">${i + 1}</td>
        <td class="sm-tl-data">${escapar(ev.data)}</td>
        <td class="sm-tl-body">
          <div class="sm-tl-titulo">${escapar(ev.titulo)}</div>
          ${ev.detalhe ? `<div class="sm-tl-detalhe">${escapar(ev.detalhe)}</div>` : ''}
        </td>
      </tr>`,
    )
    .join('')

  return `
    <div class="sm-timeline sm-timeline-vertical keep-together" data-pdf-block="atomic" data-pdf-nome="linha do tempo" style="page-break-inside:avoid;break-inside:avoid;">
      <div class="sm-tl-title">${escapar(title)}</div>
      <table class="sm-tl-table" cellpadding="0" cellspacing="0">
        <tbody>${items}</tbody>
      </table>
    </div>
  `
}

/** Escolhe o HTML da timeline conforme o estilo configurado. */
export function renderTimelineHtml(data: TimelineData | null): string {
  if (!data) return ''
  const estilo = data.estilo || 'horizontal'
  if (estilo === 'none') return ''
  if (!data.eventos?.length) return ''
  if (estilo === 'vertical') return renderTimelineVertical(data)
  return renderTimelineSvg(data)
}

/**
 * SVG puro da timeline horizontal (sem wrapper HTML) para rasterizar no DOCX.
 * Largura tipicamente ~1400px; altura proporcional ao viewBox.
 */
export function svgTimelineParaRaster(
  data: TimelineData,
  widthPx = 1400,
): { svg: string; width: number; height: number } | null {
  if (!data?.eventos?.length) return null
  const html = renderTimelineSvg(data)
  const m = html.match(/<svg[\s\S]*?<\/svg>/i)
  if (!m) return null
  const vb = m[0].match(/viewBox=["']0\s+0\s+([\d.]+)\s+([\d.]+)["']/)
  const vw = vb ? Number(vb[1]) : 720
  const vh = vb ? Number(vb[2]) : 200
  if (!vw || !vh) return null
  const heightPx = Math.max(1, Math.round((vh / vw) * widthPx))
  let svg = m[0]
  if (/width=["'][^"']*["']/.test(svg)) {
    svg = svg.replace(/width=["'][^"']*["']/, `width="${widthPx}"`)
  } else {
    svg = svg.replace(/<svg\b/, `<svg width="${widthPx}"`)
  }
  if (/height=["'][^"']*["']/.test(svg)) {
    svg = svg.replace(/height=["'][^"']*["']/, `height="${heightPx}"`)
  } else {
    svg = svg.replace(/<svg\b/, `<svg height="${heightPx}"`)
  }
  return { svg, width: widthPx, height: heightPx }
}

function cabecalhoSm(adv: DadosAdvogadoPeticao): string {
  const nome = String(adv.office_name || adv.name || 'Advocacia')
  const oabUf = String(adv.oab_uf || adv.estado || '').toUpperCase()
  const oabNum = String(adv.oab_number || '')
  const email = String(adv.email || '')
  const incluirLogo = adv.incluir_logo !== false
  const logoSrc = incluirLogo && adv.logo_url ? String(adv.logo_url).trim() : ''
  // Só <img> com data-URL válida. Sem logo / falha → sem caixinha (só o nome).
  const logoOk =
    logoSrc.startsWith('data:image/') &&
    logoSrc.length > 64 &&
    !/^data:image\/(?:gif|png|jpeg|jpg|webp|svg\+xml);base64,R0lGODlhAQABAIAAAAAAAP/i.test(
      logoSrc,
    )
  // ~2 cm de altura máx.; proporção mantida via height/max-width.
  const logo = logoOk
    ? `<img src="${logoSrc}" class="sm-logo" alt="" style="height:auto;max-height:76px;max-width:180px;width:auto;display:block;border:0;margin:0 auto;"/>`
    : ''
  const alignCenter = logo && String(adv.logo_align || '') === 'center'

  const mailLine = email
    ? `<br/><span style="font-size:9px;color:#1d4ed8;line-height:1.4;">${escapar(email)}</span>`
    : ''
  const nomeBlock = (align: 'right' | 'center') => `
            <p align="${align}" style="margin:0;padding:0;text-align:${align};font-family:'Times New Roman',Times,serif;">
              <span style="font-weight:bold;font-size:11.5px;text-transform:uppercase;line-height:1.35;color:#0A2540;">${escapar(nome)}</span><br/>
              <span style="font-size:9px;color:#444;line-height:1.4;">OAB/${escapar(oabUf)} n° ${escapar(oabNum)}</span>${mailLine}
            </p>`
  // Com logo: 2 colunas (esquerda) ou empilhado (centro). Sem logo: só o nome.
  let row: string
  if (!logo) {
    row = `<tr>
          <td valign="middle" align="right" style="vertical-align:middle;text-align:right;padding:0;overflow:visible;">${nomeBlock('right')}
          </td>
        </tr>`
  } else if (alignCenter) {
    row = `<tr>
          <td valign="middle" align="center" style="vertical-align:middle;text-align:center;padding:0 0 8px;overflow:visible;">${logo}</td>
        </tr>
        <tr>
          <td valign="middle" align="center" style="vertical-align:middle;text-align:center;padding:0;overflow:visible;">${nomeBlock('center')}
          </td>
        </tr>`
  } else {
    row = `<colgroup>
          <col style="width:160px;" />
          <col style="width:auto;" />
        </colgroup>
        <tr>
          <td width="160" valign="middle" align="left" style="width:160px;vertical-align:middle;text-align:left;padding:0;overflow:visible;">${logo}</td>
          <td valign="middle" align="right" style="vertical-align:middle;text-align:right;padding:0 0 0 10px;overflow:visible;">${nomeBlock('right')}
          </td>
        </tr>`
  }
  return `
    <div class="sm-header">
      <table class="sm-header-table" cellpadding="0" cellspacing="0" width="100%" border="0" style="width:100%;max-width:100%;border-collapse:collapse;table-layout:fixed;">
        ${row}
      </table>
      <div class="sm-header-line"></div>
    </div>
  `
}

function metaBoxHtml(
  tipoAcao: string,
  juizoDigital: boolean,
  p: Prioridades,
): string {
  const chk = (on: boolean) => (on ? '(X)' : '( )')
  const tipo = (tipoAcao || '').trim() || TIPO_ACAO_SM_NEUTRO
  const digital =
    juizoDigital !== false
      ? '<div class="sm-meta-digital">JUÍZO 100% DIGITAL</div>'
      : ''
  // Tabela 2 colunas (vazio | caixa): html2canvas/jsPDF entendem melhor que
  // text-align:right + inline-block / float / position.
  return `
    <table class="sm-meta-row" cellpadding="0" cellspacing="0">
      <tr>
        <td class="sm-meta-spacer">&nbsp;</td>
        <td class="sm-meta-cell">
          <table class="sm-meta-box" cellpadding="0" cellspacing="0">
            <tr><td class="sm-meta-inner">
              <div class="sm-meta-tipo">${escapar(tipo)}</div>
              ${digital}
              <div class="sm-meta-prio">
                <div class="sm-meta-prio-title">Prioridade Legal na tramitação processual:</div>
                <div class="sm-meta-prio-item">${chk(p.idoso)} Idoso(a) maior de 60 anos – Lei 10.741/2003;</div>
                <div class="sm-meta-prio-item">${chk(p.deficiente)} Deficiente – Lei 12.008/2009 – Laudo em anexo;</div>
                <div class="sm-meta-prio-item">${chk(p.menor)} Menor nos termos do ECA – Lei 8.069/1990;</div>
              </div>
            </td></tr>
          </table>
        </td>
      </tr>
    </table>
  `
}

/** Faixa da seção II + cabeçalho + linhas: um único bloco atômico no PDF. */
function quadroHtml(tituloSecao: string, rows: QuadroRow[]): string {
  const body = rows
    .map(
      (r, i) => `
      <tr class="${i % 2 === 0 ? 'even' : 'odd'}">
        <td class="campo">${escapar(r.campo)}</td>
        <td class="valor">${escapar(r.valor)}</td>
      </tr>`,
    )
    .join('')
  return `
    <div class="sm-quadro-bloco keep-together" data-pdf-block="atomic" data-pdf-quebra="linhas" data-pdf-nome="quadro sinóptico">
      ${sectionBar(tituloSecao)}
      <div class="sm-table-wrap">
        <div class="sm-table-caption" data-pdf-table-header="1">RESUMO DAS PRINCIPAIS INFORMAÇÕES DO PROCESSO</div>
        <table class="sm-quadro" cellpadding="0" cellspacing="0" width="100%" border="1">
          <tbody>${body}</tbody>
        </table>
      </div>
    </div>
  `
}

function provasHtml(items: ItemProvaSm[]): string {
  return `
    <div class="sm-provas">
      ${items
        .map(
          (it) => `
        <table class="sm-provas-table sm-prova-item" data-pdf-block="1" data-pdf-prova="1" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td class="sm-check">✓</td>
            <td class="sm-prova-txt"><strong>${escapar(it.nome)}</strong>${it.explicacao ? ` — ${escapar(it.explicacao)}` : ''}</td>
          </tr>
        </table>`,
        )
        .join('')}
    </div>
  `
}

function pedidosHtml(items: string[], comIntro = true): string {
  if (!items.length) return ''
  // Sem data-pdf-keep / avoid no container (seção VI é grande demais).
  // Só orphans/widows nos itens — nunca page-break-inside:avoid no bloco.
  const rows = items
    .map((it) => {
      const m = it.match(/^((?:viii|vii|vi|iv|ix|iii|ii|v|i|x)+)\.\s*([\s\S]*)$/i)
      const num = m ? m[1].toLowerCase() : ''
      const body = m ? m[2] : it
      return `
        <table class="sm-pedido-item" data-pdf-block="1" cellpadding="0" cellspacing="0" width="100%" border="0"
          style="width:100%;border-collapse:collapse;margin:0 0 8px;height:auto;max-height:none;overflow:visible;">
          <tr>
            <td style="font-size:12px;line-height:1.6;text-align:justify;padding:0;vertical-align:top;text-transform:none;orphans:2;widows:2;overflow:visible;height:auto;max-height:none;">
              <span class="sm-rom">${escapar(num)}.</span> ${escapar(limparMarkdownResidual(body))}
            </td>
          </tr>
        </table>`
    })
    .join('')
  const introHtml = comIntro
    ? `<p class="sm-para sm-pedidos-intro" data-pdf-block="1" data-pdf-keep-with-next="1">Diante do exposto, requer:</p>`
    : ''
  return `
    <div class="sm-pedidos" style="height:auto;max-height:none;overflow:visible;margin:0;padding:0;">
      ${introHtml}
      ${rows}
    </div>
  `
}

function notaDocumentoGeradoHtml(): string {
  const dataTxt = new Date().toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  return `
    <div class="sm-doc-fecho-wrap" style="margin-top:6pt;padding-top:4pt;min-height:0;">
      <div class="sm-doc-gerado">Documento gerado em ${escapar(dataTxt)} pela plataforma Marple</div>
    </div>
  `
}

function planilhaPadraoRows(dataReferencia?: string | null): QuadroRow[] {
  const { mensalFmt, totalFmt } = valorCausaSalarioMaternidade(dataReferencia)
  return [
    { campo: '1º Mês de benefício', valor: mensalFmt },
    { campo: '2º Mês de benefício', valor: mensalFmt },
    { campo: '3º Mês de benefício', valor: mensalFmt },
    { campo: '4º Mês de benefício', valor: mensalFmt },
    { campo: 'TOTAL', valor: totalFmt },
  ]
}

/** Reescreve valores da planilha com o SM vigente na data do parto. */
function normalizarPlanilhaPorParto(
  raw: string,
  dataParto: string | null,
): { rows: QuadroRow[]; nota: string } {
  const vc = valorCausaSalarioMaternidade(dataParto)
  const parsed = parseQuadro(raw)
  const rows = (parsed.length ? parsed : planilhaPadraoRows(dataParto)).map((r) => {
    if (/^total$/i.test(r.campo)) return { ...r, valor: vc.totalFmt }
    if (/mês|mes/i.test(r.campo)) return { ...r, valor: vc.mensalFmt }
    return r
  })
  const notaMatch = raw.match(/nota:\s*(.+)/i)
  const nota = vc.nota || notaMatch?.[1]?.trim() || vc.nota
  return { rows, nota }
}

function planilhaHtml(raw: string, dataParto?: string | null): string {
  const { rows, nota } = normalizarPlanilhaPorParto(raw || '', dataParto ?? null)
  const body = rows
    .map((r, i) => {
      const isTotal = /^total$/i.test(r.campo)
      const cls = isTotal ? 'total' : i % 2 === 0 ? 'even' : 'odd'
      return `<tr class="${cls}"><td>${escapar(r.campo)}</td><td class="num" align="right">${escapar(r.valor)}</td></tr>`
    })
    .join('')
  return `
    <div class="sm-anexo" style="margin-top:8pt;margin-bottom:0;padding-top:4pt;padding-bottom:0;border-top:0.5pt solid #ccc;page-break-before:auto;break-before:auto;page-break-inside:avoid;break-inside:avoid;height:auto;min-height:0;overflow:visible;">
      <div class="sm-anexo-title">ANEXO – PLANILHA DE CÁLCULO</div>
      <div class="sm-table-wrap" style="margin:4px 0 0;page-break-inside:avoid;break-inside:avoid;">
        <div class="sm-table-caption">PLANILHA DE CÁLCULO</div>
        <table class="sm-planilha" cellpadding="0" cellspacing="0" width="100%" border="1">
          <colgroup>
            <col style="width:65%;" />
            <col style="width:35%;" />
          </colgroup>
          <tbody>${body}</tbody>
        </table>
        <p class="sm-nota">${escapar(nota)}</p>
      </div>
    </div>
  `
}

function assinaturasHtml(adv: DadosAdvogadoPeticao, fechamentoRaw: string): string {
  const localData = formatarLocalData(adv)
  const pxPorCm = 96 / 2.54
  const espacoPx = Math.round(ASSINATURA_ESPACO_CM * pxPorCm * 100) / 100
  const maxAssPx = ASSINATURA_MAX_ALTURA_CM * pxPorCm
  const ass = adv.assinatura && adv.assinatura.dataUrl.startsWith('data:image/') ? adv.assinatura : null
  let imgAss = ''
  if (ass) {
    const escala = Math.min(1, maxAssPx / ass.heightPx)
    const w = Math.round(ass.widthPx * escala * 100) / 100
    const h = Math.round(ass.heightPx * escala * 100) / 100
    imgAss = `<img class="sm-assinatura-img" src="${ass.dataUrl}" alt="" width="${Math.round(w)}" height="${Math.round(h)}" style="display:block;width:${w}px;height:${h}px;max-width:none;margin:0 auto;">`
  }
  let cardIdx = 0

  // Espaço de 2,5 cm entre local/data e o traço, sempre reservado (com ou sem imagem).
  const cardHtml = (nome: string, oab: string) => `
    <td class="sm-sign-card">
      <div class="sm-assinatura-espaco" style="height:${espacoPx}px;">${cardIdx++ === 0 ? imgAss : ''}</div>
      <div class="sm-sign-line"></div>
      <div class="sm-sign-name">${escapar(nome)}</div>
      <div class="sm-sign-oab">${escapar(oab)}</div>
    </td>`

  // Prioriza dados do lawyer logado (Supabase) — evita "ADVOGADO / OAB/MA nº" vazio do texto da IA.
  const nomeAdv = String(adv.name || '').trim()
  const oabUf = String(adv.oab_uf || adv.estado || '').trim().toUpperCase()
  const oabNum = String(adv.oab_number || '').trim()

  let cards = ''
  let nCards = 1
  if (nomeAdv || oabNum) {
    const oabLabel = oabUf
      ? `OAB/${oabUf}${oabNum ? ` nº ${oabNum}` : ''}`
      : oabNum
        ? `OAB nº ${oabNum}`
        : 'OAB'
    cards = cardHtml(nomeAdv || 'Advogado(a)', oabLabel)
  } else {
    const oabLines = fechamentoRaw.match(
      /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇa-záéíóúâêôãõç\s.]+\nOAB\/.+$/gm,
    )
    if (oabLines && oabLines.length) {
      nCards = Math.min(2, oabLines.length)
      cards = oabLines
        .slice(0, 2)
        .map((block) => {
          const [nome, oab] = block.split('\n')
          return cardHtml(nome.trim(), oab.trim())
        })
        .join('')
    } else {
      cards = cardHtml('Advogado(a)', 'OAB')
    }
  }

  let body = fechamentoRaw
    .replace(/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇa-záéíóúâêôãõç\s.]+\nOAB\/.+$/gm, '')
    .replace(/^[A-Za-zÀ-ÿ ].*\/[A-Z]{2},?\s+\d{1,2}\s+de\s+\w+.*/gim, '')
    .trim()

  // Encerramento (Protesta / Dá-se à causa / Termos em que) = um bloco indivisível,
  // separado de local/data + assinatura (outro bloco indivisível).
  const encerramento = parasHtml(body)
  return `
    <div class="sm-fechamento">
      ${encerramento ? `<div class="sm-encerramento" data-pdf-block="atomic" data-pdf-nome="encerramento">${encerramento}</div>` : ''}
      <div class="sm-assinatura-bloco keep-together" data-pdf-block="1" data-pdf-keep="1" data-pdf-puxar-anterior="1" data-pdf-nome="assinatura" style="page-break-inside:avoid;break-inside:avoid;">
        <p class="sm-local-data">${escapar(localData)}.</p>
        <table class="sm-sign-row" cellpadding="0" cellspacing="0" width="100%">
          <tr>${cards.replace(/class="sm-sign-card"/g, `class="sm-sign-card"${nCards === 1 ? ' style="width:100%;"' : ''}`)}</tr>
        </table>
      </div>
    </div>
  `
}

/** Texto do rodapé para desenho nativo no jsPDF (não vai no HTML). */
export function textoRodapeSm(adv: DadosAdvogadoPeticao): string {
  const nome = String(adv.office_name || adv.name || 'Advocacia').trim()
  const { localFormatado } = resolverLocalAdvogado(adv)
  const left = nome.toUpperCase()
  return localFormatado ? `${left} | ${localFormatado}` : left
}

/** Aviso discreto de responsabilidade (Prompt M) — segunda linha do rodapé. */
export const AVISO_RODAPE_IA_SM =
  'Documento gerado com auxílio de IA. Revisão e responsabilidade do advogado.'

function sectionBar(title: string): string {
  return `<div class="sm-section-bar keep-together" data-pdf-block="1" data-pdf-keep-with-next="1">${escapar(title)}</div>`
}

function subheadSimples(title: string): string {
  // Tipografia bold apenas — sem barra lateral / fundo / border-left
  // (diferente de sectionBar azul I–VI).
  return `<div class="sm-subhead keep-together" data-pdf-block="1" data-pdf-keep-with-next="1" style="font-weight:bold;text-align:left;text-indent:0;text-transform:uppercase;margin:14px 0 6px;">${escapar(title)}</div>`
}

/**
 * Divide a seção I em TODOS os subtítulos "DA …:" (gratuidade, não incidência, etc.).
 * Usado pelo HTML/PDF e pelo DOCX — negrito, esquerda, sem recuo.
 */
export function parsePreliminaresBlocos(raw: string): PreliminarBloco[] {
  const text = limparMarkdownResidual(String(raw || '').trim())
  if (!text) return []

  const re = /(?:^|\n)\s*(DA\s+[A-ZÀ-ŸÁÉÍÓÚÂÊÔÃÕÇ][^:\n]{2,120}:)\s*/gi
  const matches: { title: string; start: number; bodyStart: number }[] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    matches.push({
      title: m[1].trim(),
      start: m.index,
      bodyStart: m.index + m[0].length,
    })
  }

  const out: PreliminarBloco[] = []

  if (!matches.length) {
    const first = text.match(/^(DA\s+[^:\n]+:)\s*/i)
    if (first) {
      out.push({
        titulo: first[1].trim(),
        corpo: text.slice(first[0].length).trim(),
      })
      return out
    }
    return [{ titulo: '', corpo: text }]
  }

  const before = text.slice(0, matches[0].start).trim()
  if (before) out.push({ titulo: '', corpo: before })

  for (let i = 0; i < matches.length; i++) {
    const end = i + 1 < matches.length ? matches[i + 1].start : text.length
    out.push({
      titulo: matches[i].title,
      corpo: text.slice(matches[i].bodyStart, end).trim(),
    })
  }
  return out
}

/**
 * Renderiza TODOS os subtítulos "DA …:" da seção I (negrito, esquerda, sem faixa azul).
 */
function renderPreliminaresHtml(raw: string, nomeCliente?: string | null): string {
  const blocs = parsePreliminaresBlocos(raw)
  if (!blocs.length) return ''
  let html = ''
  for (const b of blocs) {
    if (b.titulo) html += subheadSimples(b.titulo)
    if (b.corpo) html += parasHtml(b.corpo, '', nomeCliente)
  }
  return html
}

function extrairAssinaturasSm(
  adv: DadosAdvogadoPeticao,
  fechamentoRaw: string,
): { nome: string; oab: string }[] {
  const nomeAdv = String(adv.name || '').trim()
  const oabUf = String(adv.oab_uf || adv.estado || '').trim().toUpperCase()
  const oabNum = String(adv.oab_number || '').trim()

  if (nomeAdv || oabNum) {
    const oabLabel = oabUf
      ? `OAB/${oabUf}${oabNum ? ` nº ${oabNum}` : ''}`
      : oabNum
        ? `OAB nº ${oabNum}`
        : 'OAB'
    return [{ nome: nomeAdv || 'Advogado(a)', oab: oabLabel }]
  }

  const oabLines = fechamentoRaw.match(
    /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇa-záéíóúâêôãõç\s.]+\nOAB\/.+$/gm,
  )
  if (oabLines?.length) {
    return oabLines.slice(0, 2).map((block) => {
      const [nome, oab] = block.split('\n')
      return { nome: nome.trim(), oab: (oab || '').trim() }
    })
  }
  return [{ nome: 'Advogado(a)', oab: 'OAB' }]
}

/**
 * Extrai o conteúdo estruturado SM (mesma fonte do HTML/PDF).
 * Retorna null se o texto não for petição SM com marcadores.
 */
export function extrairConteudoSmRural(opts: {
  text: string
  adv: DadosAdvogadoPeticao
  sexoParteAutora?: string | null
  nomeCliente?: string | null
}): ConteudoSmRural | null {
  const s = lerSecoesSm(corrigirLocalNoTexto(opts.text, opts.adv))
  if (!s) return null
  const { meta, endereco, qualificacao, preliminaresRaw, quadro, provas, provasFecho } = s
  const { pedidos, fechamento, planilhaRaw } = s
  const fund = s.fundamentacao
  let { titulo, subtitulo, sinteseAntes, sinteseDepois, timeline } = s

  const dataParto = dataNascimentoDoQuadro(quadro)
  // Endereçamento = subseção do texto gerado (domicílio da autora).
  // NUNCA usar cidade do escritório como fallback do juízo competente.
  const enderecoTexto = normalizarEnderecoJef(
    normalizarEspacos(
      limparMarkdownResidual(
        endereco ||
          'AO JUÍZO FEDERAL DO JUIZADO ESPECIAL FEDERAL DA SUBSEÇÃO JUDICIÁRIA DE [Subseção]/[UF]',
      ),
    ),
  )

  const atividadeHint =
    timeline?.atividade ||
    inferirAtividadeDeQualificacao(qualificacao) ||
    ''
  const norm = normalizarTituloSubtitulo(
    titulo,
    subtitulo,
    opts.sexoParteAutora,
    atividadeHint,
  )
  titulo = norm.titulo
  subtitulo = norm.subtitulo

  if (timeline) {
    timeline = {
      ...prepararTimelineRender(
        timeline,
        textoInferenciaSexoCrianca(sinteseAntes, sinteseDepois, provas, quadro),
      ),
      atividade: alinharAtividadeTimeline(
        timeline.atividade,
        opts.sexoParteAutora,
        subtitulo,
      ),
    }
  }

  const temTimeline = Boolean(
    timeline &&
      timeline.estilo !== 'none' &&
      timeline.eventos?.length,
  )
  if (!temTimeline) {
    sinteseAntes = sinteseAntes
      .replace(/\s*A seguir,?\s+a linha do tempo[^\n.]*[.:]?\s*/gi, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
  }

  const fechamentoExtra = fechamento
    .replace(/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇa-záéíóúâêôãõç\s.]+\nOAB\/.+$/gm, '')
    .replace(/^[A-Za-zÀ-ÿ ].*\/[A-Z]{2},?\s+\d{1,2}\s+de\s+\w+.*/gim, '')
    .trim()

  const qualificacaoNorm = normalizarCaixaQualificacao(
    limparRgNaQualificacao(qualificacao || ''),
  )
  const nomeCliente =
    String(opts.nomeCliente || '').trim() ||
    inferirNomeClienteSm(qualificacaoNorm, quadro)

  return {
    meta: {
      ...meta,
      tipoAcao: flexionarTipoAcaoSm(meta.tipoAcao, opts.sexoParteAutora),
    },
    enderecoTexto,
    qualificacao: qualificacaoNorm,
    titulo: titulo.replace(/\s*SALÁRIO-MATERNIDADE\s*/gi, ' SALÁRIO-MATERNIDADE ').trim(),
    subtitulo,
    emFace: textoQualificacaoInssFixa(opts.adv?.endereco_citacao_inss),
    preliminares: parsePreliminaresBlocos(preliminaresRaw),
    quadro,
    sinteseAntes: normalizarCaixaAltaEmBloco(sinteseAntes),
    timeline: temTimeline ? timeline : null,
    sinteseDepois: normalizarCaixaAltaEmBloco(sinteseDepois),
    provas,
    provasFecho: normalizarCaixaAltaEmBloco(provasFecho),
    fundamentacao: normalizarCaixaAltaEmBloco(fund),
    pedidos,
    fechamentoExtra,
    localData: formatarLocalData(opts.adv),
    assinaturas: extrairAssinaturasSm(opts.adv, fechamento),
    planilha: normalizarPlanilhaPorParto(planilhaRaw || '', dataParto),
    nomeCliente,
  }
}

/**
 * Valida seções I–VI + pedidos i–viii antes do PDF.
 * Bloqueia petição truncada / faixas azuis vazias.
 */
export function validarCompletudeSmRural(
  text: string,
): { ok: true } | { ok: false; motivo: string } {
  const t = canonicalizarMarcadoresSm(String(text || ''))
  if (!isSmRuralStructured(t)) {
    return { ok: false, motivo: ERRO_GERACAO_INTERROMPIDA }
  }

  // Quadro sinóptico (II) saiu do corpo — vai para a folha de rosto.
  const secoes: [string, string, string][] = [
    ['I', '<<<I_PRELIMINARES>>>', '<<<END_I>>>'],
    ['III', '<<<III_SINTESE_ANTES>>>', '<<<END_III_ANTES>>>'],
    ['V', '<<<V_FUNDAMENTACAO>>>', '<<<END_V>>>'],
    ['VI', '<<<VI_PEDIDOS>>>', '<<<END_VI>>>'],
  ]

  for (const [nome, open, close] of secoes) {
    const body = bloco(t, open, close)
    if (!body || body.length < 20) {
      console.warn(`[SM_RURAL] Seção ${nome} vazia ou truncada (${body.length} chars)`)
      return { ok: false, motivo: ERRO_GERACAO_INTERROMPIDA }
    }
    // Texto sem pontuação final (corte no meio da frase)
    const tail = body.replace(/\s+/g, ' ').trim()
    if (tail.length > 40 && !/[.!?…:;"')\]]$/.test(tail) && !/\|\s*$/.test(tail)) {
      // Listas (VI) podem terminar sem ponto; a IV é validada abaixo
      if (nome !== 'VI') {
        console.warn(`[SM_RURAL] Seção ${nome} sem pontuação final — possível truncamento`)
        return { ok: false, motivo: ERRO_GERACAO_INTERROMPIDA }
      }
    }
  }

  const pedidos = parsePedidos(bloco(t, '<<<VI_PEDIDOS>>>', '<<<END_VI>>>'))
  const romanos = new Set(
    pedidos.map((p) => (p.match(/^(viii|vii|vi|iv|ix|iii|ii|v|i|x)\./i)?.[1] || '').toLowerCase()),
  )
  const exigidos = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii']
  const faltando = exigidos.filter((r) => !romanos.has(r))
  if (faltando.length > 0 || pedidos.length < 8) {
    console.warn(`[SM_RURAL] Pedidos incompletos. Faltando: ${faltando.join(', ') || 'itens'}`)
    return { ok: false, motivo: ERRO_GERACAO_INTERROMPIDA }
  }

  const diag = diagnosticarProvasSm(t)
  if (!diag.ok) {
    console.error('[SM_RURAL] Lista de provas inválida após recuperação automática', {
      motivo: diag.motivo,
      provasEstruturadas: diag.provas.length,
      movidasDaIII: diag.movidas,
      residuosNaIII: diag.residuosIII,
      temMarcadorIV: t.includes('<<<IV_PROVAS>>>'),
      temFimIV: t.includes('<<<END_IV>>>'),
    })
    return { ok: false, motivo: ERRO_PROVAS_SM }
  }

  return { ok: true }
}

export function isSmRuralStructured(text: string): boolean {
  const t = canonicalizarMarcadoresSm(text)
  return (
    t.includes('<<<SM_RURAL_V2>>>') ||
    t.includes('<<<TITULO>>>') ||
    t.includes('<<<I_PRELIMINARES>>>') ||
    t.includes('<<<II_QUADRO>>>') ||
    t.includes('<<<V_FUNDAMENTACAO>>>') ||
    t.includes('<<<VI_PEDIDOS>>>') ||
    t.includes('<<<FECHAMENTO>>>') ||
    t.includes('<<<TIMELINE>>>') ||
    t.includes('<<<QUALIFICACAO>>>')
  )
}

export function cssSmRural(comMargens: boolean): string {
  // Preview: margens no HTML. Export PDF: margens via jsPDF — mas o conteúdo
  // ainda precisa de box-sizing e overflow controlados para não cortar texto.
  const pad = comMargens
    ? 'padding: 3cm 2cm 2cm 3cm;'
    : 'padding: 0; box-sizing: border-box;'
  return `
    .pdf-page.sm-rural {
      font-family: 'Times New Roman', Times, serif;
      font-size: 12px;
      color: #1a1a1a;
      background: #fff;
      box-sizing: border-box;
      width: 794px;
      max-width: 794px;
      height: auto;
      min-height: 0;
      max-height: none;
      overflow: visible;
      overflow-x: visible;
      overflow-y: visible;
      word-wrap: break-word;
      overflow-wrap: break-word;
      white-space: normal;
      text-transform: none;
      ${pad}
    }
    .pdf-page.sm-rural,
    .pdf-page.sm-rural p,
    .pdf-page.sm-rural div,
    .pdf-page.sm-rural td,
    .pdf-page.sm-rural span,
    .pdf-page.sm-rural li,
    .sm-para,
    .sm-para-qualif,
    .sm-endereco,
    .sm-main-title,
    .sm-sub-title,
    .sm-section-bar,
    .sm-subhead,
    .sm-meta-inner,
    .sm-meta-tipo,
    .sm-fechamento,
    .sm-pedido-item td,
    .sm-prova-txt,
    .sm-quadro td,
    .sm-planilha td {
      word-wrap: break-word;
      overflow-wrap: break-word;
      max-width: 100%;
      white-space: normal;
      box-sizing: border-box;
    }
    .pdf-page.sm-rural p,
    .sm-para,
    .sm-para-qualif,
    .sm-pedidos-intro,
    .sm-pedido-item td {
      orphans: 2;
      widows: 2;
    }
    .sm-sheet {
      position: relative;
      min-height: 0;
      height: auto;
      max-height: none;
      width: 100%;
      box-sizing: border-box;
      page-break-inside: auto;
      overflow: visible;
    }
    .sm-sheet-inner { width: 100%; border-collapse: collapse; table-layout: fixed; }
    .sm-sheet-main { vertical-align: top; padding: 0; width: 100%; }
    .sm-sheet-foot { vertical-align: bottom; padding: 16px 0 0; width: 100%; }
    .sm-body { width: 100%; max-width: 100%; box-sizing: border-box; overflow: visible; height: auto; max-height: none; }
    .sm-sheet:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    /* Evitar page-break-before no fluxo — causa páginas em branco com html2canvas */
    .page-break-before { page-break-before: auto; break-before: auto; }
    .keep-together { page-break-inside: avoid !important; break-inside: avoid !important; }

    /* —— Cabeçalho: TABLE logo | dados (sem flex) —— */
    .sm-header { margin-bottom: 18px; width: 100%; }
    .sm-header-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    .sm-header-logo { width: 24%; vertical-align: middle; text-align: left; padding: 0 8px 0 0; }
    .sm-header-info { width: 76%; vertical-align: middle; text-align: right; padding: 0; }
    .sm-logo { height: auto; max-height: 76px; max-width: 180px; width: auto; display: block; }
    .sm-logo-slot { width: 60px; height: 36px; display: block; }
    .sm-office-name {
      font-weight: bold; font-size: 11.5px; color: #0A2540;
      text-transform: uppercase; letter-spacing: 0.3px; line-height: 1.35;
    }
    .sm-office-sub { font-size: 9px; color: #444; margin-top: 2px; line-height: 1.4; }
    .sm-office-mail { font-size: 9px; color: #1d4ed8; margin-top: 1px; }
    .sm-header-line {
      border: none; border-top: 1.5px solid #0A2540;
      margin-top: 8px; width: 100%; height: 0;
    }
    .sm-page-top-line {
      border: none; border-top: 1px solid #999;
      width: 100%; height: 0; margin: 0 0 14px;
    }

    /* —— Rodapé: no fluxo do documento (sem fixed/absolute) —— */
    .sm-footer { margin-top: 0; page-break-inside: avoid; break-inside: avoid; width: 100%; }
    .sm-footer-line { border: none; border-top: 1px solid #999; width: 100%; height: 0; margin: 0 0 6px; }
    .sm-footer-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    .sm-footer-left {
      text-align: left; font-weight: 600; font-size: 9px; color: #555; width: 70%;
    }
    .sm-footer-right {
      text-align: right; white-space: nowrap; font-size: 9px; color: #555; width: 30%;
    }

    .sm-endereco {
      font-weight: bold;
      font-size: 12px;
      text-transform: uppercase;
      text-align: justify;
      margin: 22px 0 20px;
      line-height: 1.55;
      page-break-after: avoid;
      width: 100%;
      max-width: 100%;
      box-sizing: border-box;
      overflow-wrap: anywhere;
      word-wrap: break-word;
    }

    /* —— Meta: tabela 2 cols + borda tracejada via border-style (sem float) —— */
    .sm-meta-row {
      width: 100%; border-collapse: collapse; table-layout: fixed;
      margin: 0 0 14px; page-break-inside: avoid;
    }
    .sm-meta-spacer { width: 46%; padding: 0; }
    .sm-meta-cell { width: 54%; padding: 0; vertical-align: top; text-align: left; }
    table.sm-meta-box {
      width: 100%; border-collapse: collapse;
      border: 1.5px dashed #0A2540;
      background: #ffffff;
    }
    .sm-meta-inner {
      padding: 10px 12px;
      font-size: 9.5px;
      line-height: 1.5;
      text-align: left;
      vertical-align: top;
      color: #1a1a1a;
      overflow-wrap: anywhere;
      word-wrap: break-word;
      max-width: 100%;
    }
    .sm-meta-tipo {
      font-weight: bold; font-size: 10.5px; color: #0A2540;
      text-transform: uppercase; margin-bottom: 4px; line-height: 1.35;
      overflow-wrap: anywhere; word-wrap: break-word;
    }
    .sm-meta-digital {
      font-weight: bold; font-size: 10.5px; color: #0A2540; margin-bottom: 8px;
    }
    .sm-meta-prio {
      border-top: 1px dashed #999; padding-top: 6px; margin-top: 4px;
    }
    .sm-meta-prio-title {
      font-weight: bold;
      text-decoration: underline;
      margin-bottom: 5px;
      font-size: 9.5px;
    }
    .sm-meta-prio-item { margin: 2px 0; line-height: 1.4; }

    .sm-main-title {
      text-align: center; font-weight: bold; font-size: 14px;
      text-transform: uppercase; color: #0A2540; margin: 16px 0 4px;
      page-break-after: avoid;
      max-width: 100%;
      width: 100%;
      box-sizing: border-box;
      line-height: 1.45;
      overflow-wrap: anywhere;
      word-break: normal;
      hyphens: none;
    }
    .sm-sub-title {
      text-align: center; font-size: 12px; font-weight: bold;
      margin: 0 0 14px; page-break-after: avoid;
    }

    .sm-section-bar {
      background: #2d5f8a;
      color: #fff;
      font-weight: bold;
      font-size: 12px;
      padding: 8px 14px;
      /* after alinhado ao .docx / sm-para (sem vão extra título→texto) */
      margin: 14px 0 6px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      width: 100%;
      max-width: 100%;
      box-sizing: border-box;
      white-space: normal;
      word-wrap: break-word;
      overflow-wrap: anywhere;
      overflow: visible;
      height: auto;
      max-height: none;
      text-overflow: unset;
      page-break-after: avoid;
      page-break-inside: avoid;
      border-left: none;
      line-height: 1.35;
    }
    .sm-subhead {
      font-weight: bold !important;
      font-size: 11.5px;
      color: #1a1a1a;
      text-align: left !important;
      text-indent: 0 !important;
      text-transform: uppercase;
      margin: 10px 0 4px;
      padding: 0;
      background: none;
      background-color: transparent;
      border: none;
      border-left: none;
      box-shadow: none;
      page-break-after: avoid;
    }

    .sm-para {
      font-size: 12px;
      line-height: 1.65;
      text-align: justify;
      text-indent: 1.25cm;
      margin: 0 0 10px;
      width: 100%;
      box-sizing: border-box;
      word-wrap: break-word;
      overflow-wrap: break-word;
      text-transform: none;
      orphans: 3;
      widows: 3;
      overflow: visible;
      height: auto;
      max-height: none;
    }
    .sm-para-qualif { text-indent: 1.25cm; text-transform: none; font-size: 12px; font-weight: normal; }

    .sm-table-wrap { margin: 10px 0 16px; page-break-inside: avoid; width: 100%; box-sizing: border-box; }
    .sm-table-caption {
      background: #1a3a5c;
      color: #fff;
      font-weight: bold;
      font-size: 10.5px;
      text-transform: uppercase;
      padding: 8px 10px;
      text-align: center;
      width: 100%;
      box-sizing: border-box;
    }
    table.sm-quadro, table.sm-planilha {
      width: 100%; border-collapse: collapse; font-size: 11px; table-layout: fixed;
      border: 1px solid #1a3a5c;
    }
    table.sm-quadro td, table.sm-planilha td {
      padding: 7px 10px; border: 1px solid #c5d0e0; vertical-align: top;
      text-transform: none;
    }
    table.sm-quadro tr.even td, table.sm-planilha tr.even td { background: #f5f5f5; }
    table.sm-quadro tr.odd td, table.sm-planilha tr.odd td { background: #ffffff; }
    table.sm-quadro td.campo { font-weight: bold; width: 42%; color: #1a1a1a; }
    table.sm-quadro td.valor { font-weight: normal; width: 58%; }
    table.sm-planilha td.num { text-align: right; white-space: nowrap; width: 35%; }
    table.sm-planilha tr.total td {
      background: #c8a951 !important;
      font-weight: bold;
      color: #1a1a1a;
    }
    .sm-nota {
      font-size: 9.5px; font-style: italic; color: #555;
      margin-top: 8px; text-align: center;
    }
    .sm-anexo {
      page-break-before: auto;
      break-before: auto;
      overflow: visible;
      height: auto;
      min-height: 0;
    }
    .sm-anexo-title {
      text-align: center; font-weight: bold; font-size: 14px;
      text-transform: uppercase; margin: 4px 0 8px; color: #0A2540;
      background: none; padding: 0;
    }

    .sm-timeline {
      margin: 14px 0 18px;
      width: 100%;
      box-sizing: border-box;
      overflow: visible;
      overflow-x: visible;
      overflow-y: visible;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
      -webkit-column-break-inside: avoid;
    }
    .sm-timeline svg {
      display: block;
      width: 100%;
      height: auto;
      overflow: visible;
      max-width: 100%;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    .sm-timeline-vertical { background: #EEF1F5; border: 1px solid #D0D7E2; padding: 12px 14px; }
    .sm-tl-title { font-weight: bold; font-size: 11.5px; color: #0A2540; margin-bottom: 10px; text-transform: uppercase; }
    .sm-tl-table { width: 100%; border-collapse: collapse; }
    .sm-tl-table td { padding: 8px 6px; vertical-align: top; border-bottom: 1px solid #d8dee8; }
    .sm-tl-num {
      font-weight: bold; color: #fff; background: #0A2540;
      text-align: center; width: 22px; height: 22px;
      line-height: 22px; font-size: 11px;
    }
    .sm-tl-data { width: 110px; font-size: 10.5px; color: #555; white-space: nowrap; }
    .sm-tl-titulo { font-weight: bold; font-size: 11.5px; color: #0A2540; }
    .sm-tl-detalhe { font-size: 10px; color: #666; margin-top: 2px; }

    .sm-provas { margin: 8px 0 10px; }
    table.sm-provas-table {
      width: 100%; border-collapse: separate; border-spacing: 0; table-layout: fixed;
      background: #f3f4f6; border: 1px solid #e5e7eb; border-radius: 4px; margin: 0 0 2.5px;
    }
    table.sm-provas-table td {
      padding: 3.6px 10px; font-size: 11px; line-height: 1.4; vertical-align: top; text-transform: none;
    }
    table.sm-provas-table td.sm-prova-txt strong { font-weight: bold; }
    table.sm-provas-table td.sm-check {
      color: #15803d; font-weight: bold; width: 22px; text-align: center;
    }
    table.sm-provas-table td.sm-prova-txt { width: auto; }

    .sm-pedidos-list { list-style: none; padding: 0; margin: 8px 0 0; }
    /* Seção VI: NUNCA avoid no container — força página em branco após item i */
    .sm-secao-vi {
      height: auto !important;
      max-height: none !important;
      overflow: visible !important;
      margin-top: 0 !important;
      margin-bottom: 0 !important;
      padding-top: 0 !important;
      page-break-inside: auto !important;
      break-inside: auto !important;
      page-break-before: auto !important;
      page-break-after: auto !important;
      break-before: auto !important;
      break-after: auto !important;
    }
    .sm-secao-vi .sm-section-bar {
      /* Só o título curto: evita cortar a barra; NÃO agrupa com todos os pedidos */
      page-break-after: avoid;
      page-break-inside: avoid;
      break-inside: avoid;
      margin-top: 18px;
      margin-bottom: 8px;
    }
    .sm-secao-vi .keep-together {
      page-break-inside: auto !important;
      break-inside: auto !important;
    }
    .sm-pedidos {
      height: auto !important;
      max-height: none !important;
      overflow: visible !important;
      margin: 0 !important;
      padding: 0 !important;
      page-break-inside: auto !important;
      break-inside: auto !important;
      page-break-before: auto !important;
      page-break-after: auto !important;
      break-before: auto !important;
      break-after: auto !important;
    }
    .sm-pedidos-list li,
    table.sm-pedido-item {
      font-size: 12px; line-height: 1.6; text-align: justify;
      margin: 0 0 8px;
      text-transform: none;
      orphans: 2;
      widows: 2;
      overflow: visible;
      height: auto;
      max-height: none;
      page-break-inside: auto !important;
      break-inside: auto !important;
      page-break-before: auto !important;
      page-break-after: auto !important;
    }
    .sm-pedidos-intro {
      margin-bottom: 6px;
      margin-top: 0;
      orphans: 2;
      widows: 2;
      page-break-after: auto;
    }
    .sm-rom { font-weight: bold; margin-right: 4px; }

    .sm-fechamento { margin-top: 12px; margin-bottom: 0; text-transform: none; overflow: visible; }
    .sm-fechamento + .sm-anexo-bloco { margin-top: 18px; }
    .sm-fecho-bloco {
      margin-bottom: 0;
      margin-top: 0;
      overflow: visible;
      height: auto;
      page-break-inside: auto !important;
      break-inside: auto !important;
      page-break-before: auto !important;
      break-before: auto !important;
    }
    .sm-local-data { text-align: center; font-size: 12px; margin: 14px 0 0; font-weight: 500; text-transform: none; }
    .sm-assinatura-espaco { display: flex; align-items: center; justify-content: center; overflow: hidden; margin: 0; padding: 0; }
    table.sm-sign-row {
      width: 100%; border-collapse: collapse; table-layout: fixed;
      margin-top: 0; page-break-inside: avoid;
    }
    td.sm-sign-card { text-align: center; vertical-align: top; padding: 0 12px; width: 50%; }
    .sm-sign-line { border-top: 1px solid #222; margin: 0 8px 8px; height: 0; }
    .sm-sign-name { font-weight: bold; font-size: 11.5px; text-transform: uppercase; }
    .sm-sign-oab { font-size: 10px; color: #333; margin-top: 2px; }

    .sm-doc-fecho-wrap {
      margin-top: 10pt;
      padding-top: 8pt;
      min-height: 0;
      width: 100%;
      box-sizing: border-box;
    }
    .sm-doc-gerado {
      text-align: center;
      font-size: 9px;
      color: #888;
      font-style: italic;
      border-top: 0.5pt solid #ddd;
      padding-top: 10pt;
      line-height: 1.4;
    }
  `
}

/**
 * Monta o HTML do modelo Custódio a partir dos marcadores da IA.
 * Tags e JSON cru nunca entram no HTML — só o conteúdo parseado.
 */
/** Infere o nome da parte autora pelo quadro ou pela abertura da qualificação. */
function inferirNomeClienteSm(
  qualificacao: string,
  quadro: QuadroRow[],
): string {
  const doQuadro = quadro.find((r) => /^nome$/i.test(r.campo))?.valor
  if (doQuadro?.trim()) return caixaTituloSeUniforme(doQuadro.trim())
  const m = String(qualificacao || '').match(/^([^,]+)/)
  return m?.[1] ? caixaTituloSeUniforme(m[1].trim()) : ''
}

export function montarHtmlSmRural(opts: {
  text: string
  adv: DadosAdvogadoPeticao
  comMargens?: boolean
  estilo?: EstiloPeticao
  /** Sexo da parte autora (masculino/feminino) — define subtítulo canônico. */
  sexoParteAutora?: string | null
  /** Nome da cliente — negrito em todo o texto corrido. */
  nomeCliente?: string | null
}): string | null {
  const s = lerSecoesSm(corrigirLocalNoTexto(opts.text, opts.adv))
  if (!s) return null
  const { meta, endereco, qualificacao, quadro, provas, provasFecho, fechamento } = s
  const preliminares = s.preliminaresRaw
  const fund = s.fundamentacao
  const pedidosAll = s.pedidos
  const planilha = s.planilhaRaw
  const { titulo, sinteseAntes, sinteseDepois } = s
  let { subtitulo, timeline } = s

  const dataParto = dataNascimentoDoQuadro(quadro)

  // Divide pedidos: i–vii no bloco principal; viii+ (honorários) junto das assinaturas
  const pedidosP4 = pedidosAll.filter((p) => !/^viii\./i.test(p.trim()))
  const pedidosP5 = pedidosAll.filter((p) => /^viii\./i.test(p.trim()))

  // Endereçamento = subseção do texto (domicílio da autora), nunca cidade do escritório.
  const enderecoTexto = normalizarEnderecoJef(
    normalizarEspacos(
      limparMarkdownResidual(
        endereco ||
          'AO JUÍZO FEDERAL DO JUIZADO ESPECIAL FEDERAL DA SUBSEÇÃO JUDICIÁRIA DE [Subseção]/[UF]',
      ),
    ),
  )

  const qualificacaoLimpa = normalizarCaixaQualificacao(
    limparRgNaQualificacao(qualificacao || ''),
  )
  const emFaceLimpo = textoQualificacaoInssFixa(opts.adv?.endereco_citacao_inss)
  const nomeCliente =
    String(opts.nomeCliente || '').trim() ||
    inferirNomeClienteSm(qualificacaoLimpa, quadro)
  const preliminaresHtml = renderPreliminaresHtml(preliminares, nomeCliente)
  const assinaturas = assinaturasHtml(opts.adv, fechamento)

  let tituloBruto = ''
  {
    const atividadeHint =
      timeline?.atividade ||
      inferirAtividadeDeQualificacao(qualificacaoLimpa) ||
      ''
    const norm = normalizarTituloSubtitulo(
      titulo,
      subtitulo,
      opts.sexoParteAutora,
      atividadeHint,
    )
    tituloBruto = norm.titulo
    subtitulo = norm.subtitulo
  }

  if (timeline) {
    timeline = {
      ...prepararTimelineRender(
        timeline,
        textoInferenciaSexoCrianca(sinteseAntes, sinteseDepois, provas, quadro),
      ),
      atividade: alinharAtividadeTimeline(
        timeline.atividade,
        opts.sexoParteAutora,
        subtitulo,
      ),
    }
  }
  const timelineHtml = renderTimelineHtml(timeline)
  const temTimeline = Boolean(timelineHtml.trim())
  // Garante quebra antes de MATERNIDADE (evita corte no hífen pelo canvas)
  tituloBruto = tituloBruto.replace(/\s*SALÁRIO-MATERNIDADE\s*/gi, ' SALÁRIO-MATERNIDADE ')
  const tituloHtml = escapar(tituloBruto.trim())
    .replace(/SALÁRIO-MATERNIDADE/gi, 'SALÁRIO-<br/>MATERNIDADE')
    .replace(/SALÁRIO-\s*<br\/>\s*MATERNIDADE/gi, 'SALÁRIO-<br/>MATERNIDADE')

  // Remove menção órfã à timeline quando o usuário optou por não exibi-la
  let sinteseAntesLimpa = sinteseAntes || ''
  let sinteseDepoisLimpa = sinteseDepois || ''
  if (!temTimeline) {
    sinteseAntesLimpa = sinteseAntesLimpa
      .replace(/\s*A seguir,?\s+a linha do tempo[^\n.]*[.:]?\s*/gi, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
  }

  const tipoAcaoFlex = flexionarTipoAcaoSm(meta.tipoAcao, opts.sexoParteAutora)
  const corpo = `
    <div data-pdf-block="1">${cabecalhoSm(opts.adv)}</div>
    <div class="sm-endereco" data-pdf-block="1">${escapar(enderecoTexto)}</div>
    <div data-pdf-block="atomic" data-pdf-nome="prioridade legal">${metaBoxHtml(tipoAcaoFlex, meta.juizoDigital, meta.prioridades)}</div>
    ${parasHtml(qualificacaoLimpa, 'sm-para-qualif', nomeCliente)}
    <div class="sm-main-title" data-pdf-block="1" data-pdf-keep-with-next="1">${tituloHtml}</div>
    <div class="sm-sub-title" data-pdf-block="1">${escapar(subtitulo)}</div>
    ${parasHtml(emFaceLimpo, '', nomeCliente)}
    ${sectionBar('I – PRELIMINARMENTE')}
    ${preliminaresHtml}
    ${sectionBar('II – SÍNTESE DO CONTEXTO FÁTICO')}
    ${parasHtml(sinteseAntesLimpa, '', nomeCliente)}
    ${temTimeline ? timelineHtml : ''}
    ${parasHtml(sinteseDepoisLimpa, '', nomeCliente)}
    ${sectionBar('III – FUNDAMENTAÇÃO JURÍDICA')}
    ${parasHtml(fund, '', nomeCliente)}
    <div class="sm-provas-bloco" data-pdf-block="atomic" data-pdf-quebra="provas" data-pdf-nome="lista de provas">
      ${sectionBar('IV – DAS PROVAS JUNTADAS AOS AUTOS')}
      ${provasHtml(estruturarProvasSm(provas))}
    </div>
    ${parasHtml(provasFecho, '', nomeCliente)}
    <div class="sm-secao-vi" style="height:auto;max-height:none;overflow:visible;margin-top:0;padding-top:0;page-break-inside:auto;break-inside:auto;">
      <div class="sm-section-bar" data-pdf-block="1" data-pdf-keep-with-next="1">${escapar('V – PEDIDO / REQUERIMENTOS')}</div>
      ${pedidosHtml(pedidosP4.length ? pedidosP4 : pedidosAll, true)}
      ${pedidosP5.length ? pedidosHtml(pedidosP5, false) : ''}
    </div>
    <div class="sm-fecho-bloco" style="margin-top:0;overflow:visible;height:auto;">
      ${assinaturas}
      <div class="sm-anexo-bloco keep-together" data-pdf-block="atomic" data-pdf-nome="planilha de cálculo" style="page-break-inside:avoid;break-inside:avoid;">
        ${planilhaHtml(planilha, dataParto)}
        ${notaDocumentoGeradoHtml()}
      </div>
    </div>
  `

  const html = `
    <style>${cssSmRural(opts.comMargens !== false)}</style>
    <div class="pdf-page sm-rural">
      ${corpo}
    </div>
  `
  return stripMarcadoresSm(html)
}
