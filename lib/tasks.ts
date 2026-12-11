/**
 * Tipos e helpers do sistema de Tarefas da equipe.
 */

export const TASK_STATUS = ['a_fazer', 'em_andamento', 'concluida'] as const
export type TaskStatus = (typeof TASK_STATUS)[number]

export const TASK_PRIORIDADES = ['baixa', 'normal', 'alta', 'urgente'] as const
export type TaskPrioridade = (typeof TASK_PRIORIDADES)[number]

export type TaskChecklistItem = {
  id: string
  texto: string
  feito: boolean
}

export type TaskRow = {
  id: string
  office_id: string
  titulo: string
  descricao: string | null
  criado_por: string
  responsavel_id: string
  status: TaskStatus
  prioridade: TaskPrioridade
  prazo: string | null
  cliente_id: string | null
  tipo_peticao: string | null
  document_id: string | null
  checklist: TaskChecklistItem[]
  created_at: string
  concluida_em: string | null
}

export const STATUS_ROTULO: Record<TaskStatus, string> = {
  a_fazer: 'A fazer',
  em_andamento: 'Em andamento',
  concluida: 'Concluída',
}

export const PRIORIDADE_ROTULO: Record<TaskPrioridade, string> = {
  baixa: 'Baixa',
  normal: 'Normal',
  alta: 'Alta',
  urgente: 'Urgente',
}

export const PRIORIDADE_COR: Record<TaskPrioridade, string> = {
  baixa: '#6B7280',
  normal: '#3B82F6',
  alta: '#F59E0B',
  urgente: '#EF4444',
}

export const STATUS_COR: Record<TaskStatus, string> = {
  a_fazer: '#6B7280',
  em_andamento: '#3B82F6',
  concluida: '#22C55E',
}

export const CHECKLIST_GERAR_PETICAO = 'Gerar petição'

export function isTaskStatus(v: unknown): v is TaskStatus {
  return typeof v === 'string' && (TASK_STATUS as readonly string[]).includes(v)
}

export function isTaskPrioridade(v: unknown): v is TaskPrioridade {
  return typeof v === 'string' && (TASK_PRIORIDADES as readonly string[]).includes(v)
}

export function novoChecklistItem(texto: string, feito = false): TaskChecklistItem {
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  return { id, texto: texto.trim(), feito }
}

export function parseChecklist(raw: unknown): TaskChecklistItem[] {
  if (!Array.isArray(raw)) return []
  const out: TaskChecklistItem[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const o = item as Record<string, unknown>
    const texto = String(o.texto ?? '').trim()
    if (!texto) continue
    out.push({
      id: String(o.id || novoChecklistItem(texto).id),
      texto,
      feito: o.feito === true,
    })
  }
  return out
}

export function progressoChecklist(items: TaskChecklistItem[]): {
  feitos: number
  total: number
  pct: number
} {
  const total = items.length
  const feitos = items.filter((i) => i.feito).length
  const pct = total === 0 ? 0 : Math.round((feitos / total) * 100)
  return { feitos, total, pct }
}

export function marcarItemGerarPeticao(items: TaskChecklistItem[]): TaskChecklistItem[] {
  return items.map((item) => {
    const t = item.texto.toLowerCase()
    if (t.includes('gerar peti')) return { ...item, feito: true }
    return item
  })
}

export function checklistComGerarPeticao(
  items: TaskChecklistItem[] | null | undefined,
  incluir: boolean
): TaskChecklistItem[] {
  const base = items ? [...items] : []
  if (!incluir) return base
  const jaTem = base.some((i) => i.texto.toLowerCase().includes('gerar peti'))
  if (!jaTem) base.push(novoChecklistItem(CHECKLIST_GERAR_PETICAO, false))
  return base
}

export function normalizeTaskRow(row: Record<string, unknown>): TaskRow {
  return {
    id: String(row.id),
    office_id: String(row.office_id),
    titulo: String(row.titulo || ''),
    descricao: row.descricao != null ? String(row.descricao) : null,
    criado_por: String(row.criado_por),
    responsavel_id: String(row.responsavel_id),
    status: isTaskStatus(row.status) ? row.status : 'a_fazer',
    prioridade: isTaskPrioridade(row.prioridade) ? row.prioridade : 'normal',
    prazo: row.prazo != null ? String(row.prazo).slice(0, 10) : null,
    cliente_id: row.cliente_id != null ? String(row.cliente_id) : null,
    tipo_peticao: row.tipo_peticao != null ? String(row.tipo_peticao) : null,
    document_id: row.document_id != null ? String(row.document_id) : null,
    checklist: parseChecklist(row.checklist),
    created_at: String(row.created_at || ''),
    concluida_em: row.concluida_em != null ? String(row.concluida_em) : null,
  }
}

/** Dias até o prazo (negativo = atrasado). null se sem prazo. */
export function diasAtePrazo(prazo: string | null | undefined, agora = new Date()): number | null {
  if (!prazo) return null
  const d = new Date(prazo.slice(0, 10) + 'T12:00:00')
  if (Number.isNaN(d.getTime())) return null
  const hoje = new Date(agora)
  hoje.setHours(12, 0, 0, 0)
  return Math.round((d.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24))
}
