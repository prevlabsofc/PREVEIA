/**
 * Catálogo de categorias e agentes de petição — fonte única para
 * a página /agentes e o fluxo de petição no chat IA Geral.
 */

export type AgenteCatalogItem = {
  key: string
  nome: string
  desc: string
  tags: string[]
}

export type IconeGrupoCatalogo =
  | 'Users'
  | 'BookOpen'
  | 'Scale'
  | 'Shield'
  | 'FileText'
  | 'Briefcase'
  | 'AlertCircle'

export type GrupoAgentesDef = {
  id: number
  label: string
  color: string
  icon: IconeGrupoCatalogo
  agentes: AgenteCatalogItem[]
}

export type AreaCatalogo = {
  label: string
  grupos: number[]
}

export const GRUPOS_AGENTES: GrupoAgentesDef[] = [
  {
    id: 1,
    label: 'Salário-Maternidade',
    color: '#D4AF37',
    icon: 'Users',
    agentes: [
      {
        key: 'salario-maternidade-rural',
        nome: 'Salário-Maternidade Segurada Especial Rural',
        desc: 'Agricultor(a) / Pescador(a) artesanal — JEF',
        tags: ['Petição Inicial', 'Réplica'],
      },
      {
        key: 'salario-maternidade-ci',
        nome: 'Salário-Maternidade Contribuinte Individual',
        desc: 'Autônoma / MEI / Diarista — JEF',
        tags: ['Petição Inicial', 'Recurso'],
      },
      {
        key: 'salario-maternidade-facultativa',
        nome: 'Salário-Maternidade Segurada Facultativa',
        desc: 'Dona de casa contribuinte — JEF',
        tags: ['Petição Inicial'],
      },
      {
        key: 'salario-maternidade-clt',
        nome: 'Salário-Maternidade CLT',
        desc: 'Empregada com carteira — Recurso INSS',
        tags: ['Recurso'],
      },
    ],
  },
  {
    id: 2,
    label: 'Aposentadoria Rural',
    color: '#22C55E',
    icon: 'BookOpen',
    agentes: [
      {
        key: 'apos-idade-rural-mulher',
        nome: 'Aposentadoria por Idade Rural — Mulher (55 anos)',
        desc: 'Segurada Especial — JEF',
        tags: ['Petição Inicial', 'Réplica'],
      },
      {
        key: 'apos-idade-rural-homem',
        nome: 'Aposentadoria por Idade Rural — Homem (60 anos)',
        desc: 'Segurado Especial — JEF',
        tags: ['Petição Inicial', 'Réplica'],
      },
      {
        key: 'apos-rural-pescador',
        nome: 'Aposentadoria Rural — Pescador Artesanal',
        desc: 'Pescador artesanal — JEF',
        tags: ['Petição Inicial'],
      },
      {
        key: 'apos-rural-garimpeiro',
        nome: 'Aposentadoria Rural — Garimpeiro/Extrativista',
        desc: 'Garimpeiro / Extrativista — JEF',
        tags: ['Petição Inicial'],
      },
    ],
  },
  {
    id: 3,
    label: 'Aposentadoria Urbana',
    color: '#3B82F6',
    icon: 'Scale',
    agentes: [
      {
        key: 'apos-tempo-contribuicao',
        nome: 'Aposentadoria por Tempo de Contribuição',
        desc: 'CLT / CI / Facultativo — JEF',
        tags: ['Petição Inicial', 'Réplica'],
      },
      {
        key: 'apos-idade-urbana',
        nome: 'Aposentadoria por Idade Urbana (65H/62M)',
        desc: 'CLT / CI / Facultativo — JEF',
        tags: ['Petição Inicial'],
      },
      {
        key: 'apos-especial-insalubridade',
        nome: 'Aposentadoria Especial — Insalubridade',
        desc: 'Trabalhador insalubre — JEF',
        tags: ['Petição Inicial', 'Laudo'],
      },
      {
        key: 'apos-invalidez',
        nome: 'Aposentadoria por Invalidez Permanente',
        desc: 'Qualquer segurado — JEF',
        tags: ['Petição Inicial'],
      },
    ],
  },
  {
    id: 4,
    label: 'Auxílio e Benefícios',
    color: '#EF4444',
    icon: 'Shield',
    agentes: [
      {
        key: 'auxilio-incapacidade',
        nome: 'Auxílio por Incapacidade Temporária (Auxílio-Doença)',
        desc: 'Qualquer segurado — JEF',
        tags: ['Petição Inicial', 'Recurso'],
      },
      {
        key: 'bpc-deficiencia',
        nome: 'BPC/LOAS — Pessoa com Deficiência',
        desc: 'Deficiente de baixa renda — JEF',
        tags: ['Petição Inicial', 'Estudo Social'],
      },
      {
        key: 'bpc-idoso',
        nome: 'BPC/LOAS — Idoso (65+ anos)',
        desc: 'Idoso de baixa renda — JEF',
        tags: ['Petição Inicial'],
      },
      {
        key: 'pensao-morte-rural',
        nome: 'Pensão por Morte — Dependente Rural',
        desc: 'Cônjuge / Filho / Dependente rural — JEF',
        tags: ['Petição Inicial', 'Réplica'],
      },
      {
        key: 'pensao-morte-urbano',
        nome: 'Pensão por Morte — Dependente Urbano',
        desc: 'Cônjuge / Filho / Dependente urbano — JEF',
        tags: ['Petição Inicial'],
      },
      {
        key: 'seguro-defeso-pescador-ribeirinho',
        nome: 'Seguro-Defeso — Pescador Ribeirinho Rural',
        desc: 'Modelo fixo V3 — JEF (União/MTE)',
        tags: ['Petição Inicial', 'Modelo fixo'],
      },
    ],
  },
  {
    id: 5,
    label: 'Revisões e Recursos',
    color: '#A855F7',
    icon: 'FileText',
    agentes: [
      {
        key: 'revisao-beneficio',
        nome: 'Revisão do Benefício — Teto Previdenciário',
        desc: 'Benefício calculado abaixo do correto',
        tags: ['Cálculo', 'Petição'],
      },
      {
        key: 'recurso-crps',
        nome: 'Recurso ao CRPS/Junta de Recursos',
        desc: 'Indeferimento INSS — Petição administrativa',
        tags: ['Recurso'],
      },
      {
        key: 'recurso-trf',
        nome: 'Recurso ao TRF (Apelação)',
        desc: 'Sentença desfavorável — Recurso judicial',
        tags: ['Recurso'],
      },
      {
        key: 'recurso-stj',
        nome: 'Recurso ao STJ (REsp)',
        desc: 'Questão de direito federal',
        tags: ['Recurso Especial'],
      },
      {
        key: 'recurso-tnu',
        nome: 'Pedido de Uniformização TNU',
        desc: 'Divergência entre JEFs — PU',
        tags: ['PU'],
      },
    ],
  },
  {
    id: 6,
    label: 'Documentos Administrativos',
    color: '#6B21A8',
    icon: 'Briefcase',
    agentes: [
      {
        key: 'requerimento-inss',
        nome: 'Requerimento Administrativo INSS',
        desc: 'Dar entrada no benefício — Carta/ofício',
        tags: ['Requerimento'],
      },
      {
        key: 'recurso-administrativo',
        nome: 'Recurso Administrativo INSS',
        desc: 'Contestar indeferimento',
        tags: ['Recurso'],
      },
      {
        key: 'pedido-reconsideracao',
        nome: 'Pedido de Reconsideração INSS',
        desc: 'Segunda chance administrativa',
        tags: ['Pedido'],
      },
      {
        key: 'carta-preposicao',
        nome: 'Carta de Preposição',
        desc: 'Autorizar preposto no INSS',
        tags: ['Carta'],
      },
      {
        key: 'procuracao-inss',
        nome: 'Procuração INSS',
        desc: 'Representar cliente no INSS',
        tags: ['Procuração'],
      },
    ],
  },
  {
    id: 7,
    label: 'Documentos do Escritório',
    color: '#888888',
    icon: 'AlertCircle',
    agentes: [
      {
        key: 'contrato-honorarios-exito',
        nome: 'Contrato de Honorários — Percentual (Êxito)',
        desc: 'Honorários só se ganhar',
        tags: ['Contrato'],
      },
      {
        key: 'contrato-honorarios-fixo',
        nome: 'Contrato de Honorários — Valor Fixo',
        desc: 'Valor fixo mensal ou por ato',
        tags: ['Contrato'],
      },
      {
        key: 'declaracao-hipossuficiencia',
        nome: 'Declaração de Hipossuficiência',
        desc: 'Gratuidade da justiça',
        tags: ['Declaração'],
      },
      {
        key: 'relatorio-audiencia',
        nome: 'Relatório de Audiência',
        desc: 'Documentar o ocorrido na audiência',
        tags: ['Relatório'],
      },
    ],
  },
]

export const AREAS_AGENTES: AreaCatalogo[] = [
  { label: 'Previdenciário', grupos: [1, 4] },
  { label: 'Rural', grupos: [2] },
  { label: 'Urbano', grupos: [3] },
  { label: 'Recursos', grupos: [5] },
  { label: 'Documentos', grupos: [6, 7] },
]

/** Valor do filtro: 'Todos' | rótulo de área | `grupo-<id>` */
export function gruposDoFiltro(valor: string): number[] | null {
  if (valor === 'Todos') return null
  if (valor.startsWith('grupo-')) return [Number(valor.slice(6))]
  return AREAS_AGENTES.find(a => a.label === valor)?.grupos ?? null
}

export function rotuloDoFiltro(valor: string): string {
  if (valor === 'Todos') return 'Todas as categorias'
  if (valor.startsWith('grupo-')) {
    return GRUPOS_AGENTES.find(g => g.id === Number(valor.slice(6)))?.label ?? valor
  }
  return valor
}

export function encontrarAgenteNoCatalogo(key: string): {
  grupo: GrupoAgentesDef
  agente: AgenteCatalogItem
} | null {
  for (const grupo of GRUPOS_AGENTES) {
    const agente = grupo.agentes.find(a => a.key === key)
    if (agente) return { grupo, agente }
  }
  return null
}

export function isAgenteSmRural(key: string): boolean {
  return key === 'salario-maternidade-rural'
}

export function isAgenteSeguroDefeso(key: string): boolean {
  return key === 'seguro-defeso-pescador-ribeirinho'
}

export function isAgenteSalarioMaternidade(key: string): boolean {
  return key.includes('salario-maternidade')
}

/** Reexport — peças rurais de segurado especial (exceto Seguro-Defeso). */
export {
  isAgenteSeguradoEspecialRural,
  AGENTES_SEGURADO_ESPECIAL_RURAL,
} from '@/lib/agentes/atividade-segurado-especial'
