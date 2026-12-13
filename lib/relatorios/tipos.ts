export type PeriodoPreset = '7d' | '30d' | '90d' | 'custom'

export type RelatorioFiltro = {
  preset: PeriodoPreset
  inicio: string // ISO
  fim: string // ISO
  officeId?: string | null
}

export type UsoGeral = {
  escritoriosAtivos: number
  usuariosAtivosDiario: number
  usuariosAtivosSemanal: number
  usuariosAtivosMensal: number
  peticoes: number
  mensagens: number
  contratos: number
  analises: number
  documentosGerados: number
}

export type UsoRecursoItem = {
  recurso: string
  acao: string
  total: number
}

export type UsoPorRecurso = {
  totais: UsoRecursoItem[]
  maisUsados: UsoRecursoItem[]
  nuncaUsados: string[]
}

export type EscritorioRanking = {
  officeId: string
  nome: string
  usos: number
  ultimoAcesso: string | null
  cotaUsada: number
  cotaLimite: number | null
  funcoesDesligadas: string[]
  plano: string | null
}

export type CustoIaEscritorio = {
  officeId: string
  nome: string
  custoBrl: number
  chamadas: number
  receitaEstimadaBrl: number
  margemBrl: number
  plano: string | null
}

export type RiscoRetencao = {
  officeId: string
  nome: string
  ultimoAcesso: string | null
  diasSemUso: number
}

export type RelatorioCompleto = {
  filtro: RelatorioFiltro
  usoGeral: UsoGeral
  usoPorRecurso: UsoPorRecurso
  porEscritorio: EscritorioRanking[]
  custoIa: CustoIaEscritorio[]
  retencaoRisco: RiscoRetencao[]
}
