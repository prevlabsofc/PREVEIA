/**
 * Checklists prontos para tarefas (Administrativo / Judicial × benefício).
 * Fonte estática para o Fernando revisar — não inventar motor paralelo.
 */

import { novoChecklistItem, type TaskChecklistItem } from '@/lib/tasks'

export type TaskCategoria = 'administrativo' | 'judicial'

export const TASK_CATEGORIAS: TaskCategoria[] = ['administrativo', 'judicial']

export const TASK_CATEGORIA_ROTULO: Record<TaskCategoria, string> = {
  administrativo: 'Administrativo',
  judicial: 'Judicial',
}

export const TASK_CATEGORIA_SUB: Record<TaskCategoria, string> = {
  administrativo: 'INSS',
  judicial: 'Ação / PJe',
}

/** Benefícios suportados no modal Nova tarefa. */
export const TASK_BENEFICIOS = [
  'Salário-Maternidade Rural',
  'Salário-Maternidade Urbano',
  'Aposentadoria por Idade Rural',
  'Aposentadoria por Idade Urbana',
  'Aposentadoria por Tempo/Programada',
  'BPC/LOAS Idoso',
  'BPC/LOAS Deficiente',
  'Auxílio por Incapacidade Temporária',
  'Aposentadoria por Incapacidade Permanente',
  'Pensão por Morte',
  'Auxílio-Reclusão',
  'Outro',
] as const

export type TaskBeneficio = (typeof TASK_BENEFICIOS)[number]

export function isTaskCategoria(v: unknown): v is TaskCategoria {
  return v === 'administrativo' || v === 'judicial'
}

export function isTaskBeneficio(v: unknown): v is TaskBeneficio {
  return typeof v === 'string' && (TASK_BENEFICIOS as readonly string[]).includes(v)
}

const BASE_ADMINISTRATIVO: string[] = [
  'Conferir documentos pessoais (RG/CPF, comprovante de residência)',
  'Puxar CNIS e conferir vínculos/contribuições',
  'Reunir provas específicas do benefício (rurais: autodeclaração, notas, ITR, declarações; incapacidade: laudos e exames; BPC: CadÚnico e renda)',
  'Protocolar o requerimento no Meu INSS',
  'Acompanhar e cumprir exigências',
  'Agendar/acompanhar perícia ou avaliação social (se houver)',
  'Receber a decisão e avisar o cliente',
  'Se indeferido: recurso ao CRPS ou ação judicial',
]

const BASE_JUDICIAL: string[] = [
  'Analisar o indeferimento (ou a demora) do INSS',
  'Reunir provas e documentos da inicial',
  'Gerar a petição inicial no Marple',
  'Revisar e protocolar (PJe/eproc) no juízo competente',
  'Acompanhar citação e contestação do INSS',
  'Perícia / audiência (testemunhas, se rural)',
  'Réplica e manifestações',
  'Sentença: avisar o cliente; recorrer se necessário',
  'Cumprimento: implantação do benefício e RPV/precatório',
]

/** Itens extras por benefício (somados à base). */
const EXTRAS_POR_BENEFICIO: Partial<Record<TaskBeneficio, string[]>> = {
  'Salário-Maternidade Rural': [
    'Certidão de nascimento da criança',
    'Prova de atividade rural nos 10 meses anteriores ao parto',
    'Autodeclaração de segurada especial (art. 38-B)',
  ],
  'Salário-Maternidade Urbano': [
    'Certidão de nascimento da criança',
    'Comprovante de qualidade de segurada (CNIS/CTPS)',
  ],
  'Aposentadoria por Idade Rural': [
    'Prova de atividade rural (declarações, notas, ITR, fotos)',
    'Testemunhas disponíveis para eventual audiência',
  ],
  'Aposentadoria por Idade Urbana': [
    'Conferir carência de 180 contribuições no CNIS',
  ],
  'Aposentadoria por Tempo/Programada': [
    'Conferir tempo de contribuição e regras de transição',
  ],
  'BPC/LOAS Idoso': [
    'CadÚnico atualizado',
    'Composição familiar e renda per capita',
  ],
  'BPC/LOAS Deficiente': [
    'CadÚnico atualizado',
    'Composição familiar e renda per capita',
    'Laudos e exames com CID atualizados',
  ],
  'Auxílio por Incapacidade Temporária': [
    'Laudos e exames recentes com CID',
    'Atestado médico (≥15 dias, se aplicável)',
  ],
  'Aposentadoria por Incapacidade Permanente': [
    'Laudos e exames recentes com CID',
    'Histórico de tratamentos e afastamentos',
  ],
  'Pensão por Morte': [
    'Certidão de óbito',
    'Prova de dependência / qualidade de dependente',
  ],
  'Auxílio-Reclusão': [
    'Atestado de reclusão atualizado',
    'Prova de dependência econômica',
  ],
}

function textosParaItens(textos: string[]): TaskChecklistItem[] {
  return textos.map((t) => novoChecklistItem(t, false))
}

/** Checklist pronto: base da categoria + extras do benefício (sem duplicar texto). */
export function checklistPronto(
  categoria: TaskCategoria,
  beneficio: string | null | undefined,
): TaskChecklistItem[] {
  const base = categoria === 'judicial' ? BASE_JUDICIAL : BASE_ADMINISTRATIVO
  const extras =
    beneficio && isTaskBeneficio(beneficio)
      ? EXTRAS_POR_BENEFICIO[beneficio] || []
      : []
  const seen = new Set<string>()
  const out: string[] = []
  for (const t of [...base, ...extras]) {
    const key = t.trim().toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(t)
  }
  return textosParaItens(out)
}

/** Título automático: `<Categoria> · <Benefício> · <Cliente>`. */
export function tituloAutomaticoTarefa(opts: {
  categoria: TaskCategoria | null | undefined
  beneficio: string | null | undefined
  clienteNome: string | null | undefined
}): string {
  const partes: string[] = []
  if (opts.categoria && isTaskCategoria(opts.categoria)) {
    partes.push(TASK_CATEGORIA_ROTULO[opts.categoria])
  }
  if (opts.beneficio?.trim()) partes.push(opts.beneficio.trim())
  if (opts.clienteNome?.trim()) partes.push(opts.clienteNome.trim())
  return partes.join(' · ')
}

export function tipoTarefaDaCategoria(categoria: TaskCategoria): 'administrativo' | 'peticao' {
  return categoria === 'judicial' ? 'peticao' : 'administrativo'
}
