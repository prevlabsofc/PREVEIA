/**
 * Mapeamento município → Subseção Judiciária (JEF / Justiça Federal).
 *
 * Fonte oficial TRF1:
 * https://www.trf1.jus.br/trf1/secoes-judiciarias/jurisdicao
 *
 * Política: NÃO inventar vínculos município→sede além das sedes óbvias
 * e mapeamentos confirmados. Município fora da tabela exige preenchimento
 * manual da subseção no formulário (não trava a geração).
 *
 * Persistência espelhada em `public.subsecoes_judiciarias` (migration).
 */

import {
  juizoSecaoCapitalTexto,
  juizoSubsecaoTexto,
  SECAO_JUDICIARIA_CAPITAL_TRF1,
} from '@/lib/jurisdicao/secao-capital-trf1'

export type MapeamentoSubsecao = {
  /** Nome do município (canônico, Title Case). */
  municipio: string
  uf: string
  /** Nome da cidade-sede da subseção (sem "/UF"). */
  subsecao: string
  /** TRF responsável (ex.: TRF1). */
  trf: string
  /** Código IBGE do município quando conhecido (opcional). */
  municipio_ibge?: string | null
  /** Origem do vínculo. */
  fonte: string
  /** Se o município tem JEF/subseção local (false → competência da sede indicada em `subsecao`). */
  tem_subsecao: boolean
  /** Texto forense exato do juízo (quando sede local ou capital). */
  nome_exato_do_juizado: string | null
  /** Rótulo da seção na capital do estado (fallback documental). */
  secao_judiciaria_capital: string | null
  /** Redação do juizado a validar com Fernando. */
  a_confirmar_fernando: boolean
}

const FONTE_TRF1 =
  'https://www.trf1.jus.br/trf1/secoes-judiciarias/jurisdicao'
const FONTE_REVISOR = 'Confirmado pelo revisor do produto (Lago da Pedra → Bacabal)'
const FONTE_SEDE = `Sede da própria subseção — ${FONTE_TRF1}`
const FONTE_CAPITAL_FALLBACK =
  'Município sem subseção local — competência da seção judiciária na capital'

/** Sedes de Subseção Judiciária por UF do TRF1 (lista conservadora das sedes). */
const SEDES_TRF1: Record<string, readonly string[]> = {
  AC: ['Rio Branco', 'Cruzeiro do Sul'],
  AM: ['Manaus', 'Tabatinga'],
  AP: ['Macapá'],
  BA: [
    'Salvador',
    'Feira de Santana',
    'Ilhéus',
    'Vitória da Conquista',
    'Barreiras',
    'Juazeiro',
    'Eunápolis',
    'Guanambi',
    'Itabuna',
    'Jequié',
  ],
  DF: ['Brasília'],
  GO: ['Goiânia', 'Anápolis', 'Rio Verde', 'Luziânia', 'Itumbiara'],
  MA: [
    'São Luís',
    'Imperatriz',
    'Caxias',
    'Bacabal',
    'Balsas',
    'Pinheiro',
    'Santa Inês',
    'Chapadinha',
    'Presidente Dutra',
  ],
  MT: ['Cuiabá', 'Rondonópolis', 'Sinop', 'Cáceres', 'Barra do Garças'],
  PA: [
    'Belém',
    'Santarém',
    'Marabá',
    'Castanhal',
    'Altamira',
    'Redenção',
    'Paragominas',
    'Itaituba',
  ],
  PI: ['Teresina', 'Parnaíba', 'Picos', 'Floriano'],
  RO: ['Porto Velho', 'Ji-Paraná', 'Vilhena', 'Cacoal'],
  RR: ['Boa Vista'],
  TO: ['Palmas', 'Araguaína', 'Gurupi'],
}

type ExtraSubsecao = Omit<MapeamentoSubsecao, 'trf' | 'fonte'> & {
  fonte?: string
}

/** Vínculos município → subseção confirmados além das sedes. */
const EXTRAS_CONFIRMADOS: ExtraSubsecao[] = [
  {
    municipio: 'Lago da Pedra',
    uf: 'MA',
    subsecao: 'Bacabal',
    tem_subsecao: false,
    nome_exato_do_juizado: null,
    secao_judiciaria_capital: SECAO_JUDICIARIA_CAPITAL_TRF1.MA?.rotuloSecao ?? null,
    a_confirmar_fernando: false,
  },
  {
    municipio: 'Parintins',
    uf: 'AM',
    subsecao: 'Manaus',
    tem_subsecao: false,
    nome_exato_do_juizado: null,
    secao_judiciaria_capital: SECAO_JUDICIARIA_CAPITAL_TRF1.AM?.rotuloSecao ?? null,
    a_confirmar_fernando: false,
    fonte: 'Competência JEF na capital — TRF1/AM',
  },
]

function enrichSede(uf: string, sede: string): MapeamentoSubsecao {
  const ufKey = uf.toUpperCase()
  const cap = SECAO_JUDICIARIA_CAPITAL_TRF1[ufKey]
  const isCapital =
    cap &&
    normalizarChaveMunicipio(sede) === normalizarChaveMunicipio(cap.capital)
  if (isCapital && cap) {
    return {
      municipio: sede,
      uf: ufKey,
      subsecao: sede,
      trf: 'TRF1',
      fonte: FONTE_SEDE,
      tem_subsecao: true,
      nome_exato_do_juizado: juizoSecaoCapitalTexto(ufKey),
      secao_judiciaria_capital: cap.rotuloSecao,
      a_confirmar_fernando: false,
    }
  }
  const adjunto = ufKey === 'PA' && normalizarChaveMunicipio(sede) === 'santarem'
  const nomeExato = juizoSubsecaoTexto(sede, ufKey, { adjunto })
  return {
    municipio: sede,
    uf: ufKey,
    subsecao: sede,
    trf: 'TRF1',
    fonte: FONTE_SEDE,
    tem_subsecao: true,
    nome_exato_do_juizado: nomeExato,
    secao_judiciaria_capital: cap?.rotuloSecao ?? null,
    a_confirmar_fernando: !adjunto,
  }
}

function sedesParaMapeamento(): MapeamentoSubsecao[] {
  const out: MapeamentoSubsecao[] = []
  for (const [uf, sedes] of Object.entries(SEDES_TRF1)) {
    for (const sede of sedes) {
      out.push(enrichSede(uf, sede))
    }
  }
  for (const e of EXTRAS_CONFIRMADOS) {
    out.push({
      ...e,
      trf: 'TRF1',
      fonte: e.fonte || FONTE_REVISOR,
    })
  }
  return out
}

/** Tabela município → subseção (somente vínculos confirmados / sedes). */
export const MAPEAMENTO_SUBSECOES: MapeamentoSubsecao[] = sedesParaMapeamento()

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '')
}

/** Normaliza nome de município para comparação (sem acento, lower, trim). */
export function normalizarChaveMunicipio(nome: string): string {
  return stripAccents(String(nome || ''))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Formata "Bacabal" + "MA" → "Bacabal/MA". Se já tiver "/", mantém. */
export function formatarSubsecaoUf(subsecao: string, uf?: string): string {
  const s = String(subsecao || '').trim()
  if (!s) return ''
  if (/\//.test(s)) return s.replace(/\s*\/\s*/, '/').trim()
  const u = String(uf || '').trim().toUpperCase()
  return u ? `${s}/${u}` : s
}

/**
 * Busca registro completo do mapeamento (município de domicílio da parte).
 */
export function buscarRegistroSubsecao(
  municipio: string,
  uf: string,
): MapeamentoSubsecao | null {
  const munKey = normalizarChaveMunicipio(municipio)
  const ufKey = String(uf || '').trim().toUpperCase()
  if (!munKey || !ufKey) return null
  const hit = MAPEAMENTO_SUBSECOES.find(
    (m) =>
      m.uf.toUpperCase() === ufKey &&
      normalizarChaveMunicipio(m.municipio) === munKey,
  )
  return hit ?? null
}

/**
 * Busca a subseção competente para o município/UF.
 * Retorna "Cidade/UF" ou null se não houver mapeamento confirmado.
 */
export function buscarSubsecao(
  municipio: string,
  uf: string,
): string | null {
  const hit = buscarRegistroSubsecao(municipio, uf)
  if (!hit) return null
  return formatarSubsecaoUf(hit.subsecao, hit.uf)
}

/**
 * Sugestão para o formulário: mapeamento confirmado ou capital da seção (TRF1).
 */
export function sugerirSubsecaoJudiciaria(
  municipio: string,
  uf: string,
): string | null {
  const sub = buscarSubsecao(municipio, uf)
  if (sub) return sub
  const ufKey = String(uf || '').trim().toUpperCase()
  const cap = SECAO_JUDICIARIA_CAPITAL_TRF1[ufKey]
  if (cap && ufTemSubsecoesMapeadas(ufKey)) {
    return formatarSubsecaoUf(cap.capital, ufKey)
  }
  return null
}

/** Lista de subseções distintas de uma UF (para o select do formulário). */
export function listarSubsecoesUf(uf: string): string[] {
  const ufKey = String(uf || '').trim().toUpperCase()
  const set = new Set<string>()
  for (const m of MAPEAMENTO_SUBSECOES) {
    if (m.uf.toUpperCase() === ufKey) {
      set.add(formatarSubsecaoUf(m.subsecao, m.uf))
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

/** Extrai só o nome da cidade da subseção ("Bacabal/MA" → "Bacabal"). */
export function nomeSubsecaoSemUf(subsecaoUf: string): string {
  const s = String(subsecaoUf || '').trim()
  const i = s.indexOf('/')
  return i >= 0 ? s.slice(0, i).trim() : s
}

/** True se a UF tem ao menos uma subseção mapeada no catálogo. */
export function ufTemSubsecoesMapeadas(uf: string): boolean {
  return listarSubsecoesUf(uf).length > 0
}

/** Resolve `nome_exato` para domicílio com ou sem subseção local. */
export function resolverNomeExatoJuizadoRegistro(
  reg: MapeamentoSubsecao,
): { texto: string | null; aConfirmar: boolean } {
  if (reg.tem_subsecao && reg.nome_exato_do_juizado) {
    return {
      texto: reg.nome_exato_do_juizado,
      aConfirmar: reg.a_confirmar_fernando,
    }
  }
  if (!reg.tem_subsecao && reg.subsecao) {
    const sede = MAPEAMENTO_SUBSECOES.find(
      (m) =>
        m.uf.toUpperCase() === reg.uf.toUpperCase() &&
        m.tem_subsecao &&
        normalizarChaveMunicipio(m.municipio) ===
          normalizarChaveMunicipio(reg.subsecao),
    )
    if (sede?.nome_exato_do_juizado) {
      return {
        texto: sede.nome_exato_do_juizado,
        aConfirmar: sede.a_confirmar_fernando,
      }
    }
    const cap = juizoSecaoCapitalTexto(reg.uf)
    if (cap) return { texto: cap, aConfirmar: false }
  }
  if (reg.nome_exato_do_juizado) {
    return {
      texto: reg.nome_exato_do_juizado,
      aConfirmar: reg.a_confirmar_fernando,
    }
  }
  return { texto: null, aConfirmar: reg.a_confirmar_fernando }
}

export { FONTE_CAPITAL_FALLBACK }