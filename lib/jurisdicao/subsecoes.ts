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
}

const FONTE_TRF1 =
  'https://www.trf1.jus.br/trf1/secoes-judiciarias/jurisdicao'
const FONTE_REVISOR = 'Confirmado pelo revisor do produto (Lago da Pedra → Bacabal)'
const FONTE_SEDE = `Sede da própria subseção — ${FONTE_TRF1}`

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

/** Vínculos município → subseção confirmados além das sedes. */
const EXTRAS_CONFIRMADOS: Omit<MapeamentoSubsecao, 'trf' | 'fonte'>[] = [
  { municipio: 'Lago da Pedra', uf: 'MA', subsecao: 'Bacabal' },
  // TODO-INTEGRACAO Fernando valida: Campinas/SP (e demais municípios do TRF3)
  // não estão neste mapa — hoje só TRF1 + extras confirmados. Arquivo: lib/jurisdicao/subsecoes.ts
]

function sedesParaMapeamento(): MapeamentoSubsecao[] {
  const out: MapeamentoSubsecao[] = []
  for (const [uf, sedes] of Object.entries(SEDES_TRF1)) {
    for (const sede of sedes) {
      out.push({
        municipio: sede,
        uf,
        subsecao: sede,
        trf: 'TRF1',
        fonte: FONTE_SEDE,
      })
    }
  }
  for (const e of EXTRAS_CONFIRMADOS) {
    out.push({
      ...e,
      trf: 'TRF1',
      fonte: FONTE_REVISOR,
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
 * Busca a subseção competente para o município/UF.
 * Retorna "Cidade/UF" ou null se não houver mapeamento confirmado.
 */
export function buscarSubsecao(
  municipio: string,
  uf: string,
): string | null {
  const munKey = normalizarChaveMunicipio(municipio)
  const ufKey = String(uf || '').trim().toUpperCase()
  if (!munKey || !ufKey) return null

  const hit = MAPEAMENTO_SUBSECOES.find(
    (m) =>
      m.uf.toUpperCase() === ufKey &&
      normalizarChaveMunicipio(m.municipio) === munKey,
  )
  if (!hit) return null
  return formatarSubsecaoUf(hit.subsecao, hit.uf)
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
