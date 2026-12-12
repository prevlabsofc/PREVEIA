/**
 * Tipos e helpers do sistema de Tarefas da equipe.
 */

export const TASK_STATUS = ['a_fazer', 'em_andamento', 'concluida'] as const
export type TaskStatus = (typeof TASK_STATUS)[number]

export const TASK_PRIORIDADES = ['baixa', 'normal', 'alta', 'urgente'] as const
export type TaskPrioridade = (typeof TASK_PRIORIDADES)[number]

/** Tipos genéricos de tarefa (não só petição). */
export const TASK_TIPOS = [
  'peticao',
  'ligar_contatar',
  'reuniao_atendimento',
  'protocolo',
  'prazo_processual',
  'juntar_documentos',
  'pericia_audiencia',
  'administrativo',
  'outro',
] as const
export type TaskTipo = (typeof TASK_TIPOS)[number]

export type TaskChecklistItem = {
  id: string
  texto: string
  feito: boolean
  /** Quem marcou (lawyers.id) — espelhado em task_events. */
  feito_por?: string | null
  feito_por_nome?: string | null
  feito_em?: string | null
}

export type TaskVisibilidade = 'equipe' | 'responsavel'

export type TaskRow = {
  id: string
  office_id: string | null
  titulo: string
  descricao: string | null
  criado_por: string
  responsavel_id: string
  responsavel_ids: string[]
  observador_ids: string[]
  tipo_tarefa: TaskTipo
  /** administrativo | judicial — coluna opcional (migration 20270111). */
  categoria: 'administrativo' | 'judicial' | null
  beneficio: string | null
  status: TaskStatus
  prioridade: TaskPrioridade
  prazo: string | null
  cliente_id: string | null
  tipo_peticao: string | null
  document_id: string | null
  checklist: TaskChecklistItem[]
  created_at: string
  iniciada_em: string | null
  concluida_em: string | null
  ocultar_criador: boolean
  visibilidade: TaskVisibilidade
}

export type TaskEventTipo =
  | 'criada'
  | 'status'
  | 'iniciada'
  | 'concluida'
  | 'reaberta'
  | 'delegada'
  | 'comentario'
  | 'campo'
  | 'checklist'

export type TaskEventRow = {
  id: string
  task_id: string
  actor_id: string | null
  tipo: string
  mensagem: string | null
  payload: Record<string, unknown>
  created_at: string
  actor_nome?: string | null
}

export type TaskCommentRow = {
  id: string
  task_id: string
  autor_id: string
  corpo: string
  mentions: string[]
  created_at: string
  autor_nome?: string | null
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

export const TIPO_TAREFA_ROTULO: Record<TaskTipo, string> = {
  peticao: 'Petição',
  ligar_contatar: 'Ligar/contatar cliente',
  reuniao_atendimento: 'Reunião/atendimento',
  protocolo: 'Protocolo',
  prazo_processual: 'Prazo processual',
  juntar_documentos: 'Juntar documentos',
  pericia_audiencia: 'Perícia/audiência',
  administrativo: 'Administrativo',
  outro: 'Outro',
}

/** Cor e ícone Lucide (nome) por tipo — UI resolve o componente. */
export const TIPO_TAREFA_VISUAL: Record<
  TaskTipo,
  { cor: string; icon: string }
> = {
  peticao: { cor: '#D4AF37', icon: 'FileText' },
  ligar_contatar: { cor: '#22C55E', icon: 'Phone' },
  reuniao_atendimento: { cor: '#3B82F6', icon: 'Users' },
  protocolo: { cor: '#8B5CF6', icon: 'Send' },
  prazo_processual: { cor: '#EF4444', icon: 'Clock' },
  juntar_documentos: { cor: '#F59E0B', icon: 'FolderPlus' },
  pericia_audiencia: { cor: '#EC4899', icon: 'Scale' },
  administrativo: { cor: '#6B7280', icon: 'Briefcase' },
  outro: { cor: '#94A3B8', icon: 'CircleDot' },
}

export const CHECKLIST_GERAR_PETICAO = 'Gerar petição'

export function isTaskStatus(v: unknown): v is TaskStatus {
  return typeof v === 'string' && (TASK_STATUS as readonly string[]).includes(v)
}

export function isTaskPrioridade(v: unknown): v is TaskPrioridade {
  return typeof v === 'string' && (TASK_PRIORIDADES as readonly string[]).includes(v)
}

export function isTaskTipo(v: unknown): v is TaskTipo {
  return typeof v === 'string' && (TASK_TIPOS as readonly string[]).includes(v)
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
      feito_por: o.feito_por != null ? String(o.feito_por) : null,
      feito_por_nome: o.feito_por_nome != null ? String(o.feito_por_nome) : null,
      feito_em: o.feito_em != null ? String(o.feito_em) : null,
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

function parseIdList(raw: unknown, fallback: string[]): string[] {
  if (Array.isArray(raw)) {
    const ids = raw
      .map((x) => String(x || '').trim())
      .filter(Boolean)
    return [...new Set(ids)]
  }
  return [...new Set(fallback.filter(Boolean))]
}

export function normalizeTaskRow(row: Record<string, unknown>): TaskRow {
  const responsavelId = String(row.responsavel_id || '')
  const responsavelIds = parseIdList(
    row.responsavel_ids,
    responsavelId ? [responsavelId] : []
  )
  if (responsavelId && !responsavelIds.includes(responsavelId)) {
    responsavelIds.unshift(responsavelId)
  }
  const observadorIds = parseIdList(row.observador_ids, [])

  let tipo: TaskTipo = 'outro'
  if (isTaskTipo(row.tipo_tarefa)) tipo = row.tipo_tarefa
  else if (row.tipo_peticao) tipo = 'peticao'

  const vis =
    row.visibilidade === 'responsavel' ? 'responsavel' : 'equipe'

  const categoria =
    row.categoria === 'administrativo' || row.categoria === 'judicial'
      ? row.categoria
      : null

  return {
    id: String(row.id),
    office_id: row.office_id != null ? String(row.office_id) : null,
    titulo: String(row.titulo || ''),
    descricao: row.descricao != null ? String(row.descricao) : null,
    criado_por: String(row.criado_por),
    responsavel_id: responsavelIds[0] || responsavelId,
    responsavel_ids: responsavelIds,
    observador_ids: observadorIds,
    tipo_tarefa: tipo,
    categoria,
    beneficio: row.beneficio != null ? String(row.beneficio) : null,
    status: isTaskStatus(row.status) ? row.status : 'a_fazer',
    prioridade: isTaskPrioridade(row.prioridade) ? row.prioridade : 'normal',
    prazo: row.prazo != null ? String(row.prazo).slice(0, 10) : null,
    cliente_id: row.cliente_id != null ? String(row.cliente_id) : null,
    tipo_peticao: row.tipo_peticao != null ? String(row.tipo_peticao) : null,
    document_id: row.document_id != null ? String(row.document_id) : null,
    checklist: parseChecklist(row.checklist),
    created_at: String(row.created_at || ''),
    iniciada_em: row.iniciada_em != null ? String(row.iniciada_em) : null,
    concluida_em: row.concluida_em != null ? String(row.concluida_em) : null,
    ocultar_criador: row.ocultar_criador === true,
    visibilidade: vis,
  }
}

/** Formata data/hora curta: "11/12 às 01:49" */
export function formatarDataHoraCurta(iso: string | null | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const dia = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return `${dia} às ${hora}`
}

/** Duração legível entre dois instantes (ex.: "1h21", "45min", "2d 3h"). */
export function formatarDuracao(
  inicioIso: string | null | undefined,
  fimIso: string | null | undefined
): string | null {
  if (!inicioIso || !fimIso) return null
  const a = new Date(inicioIso).getTime()
  const b = new Date(fimIso).getTime()
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return null
  const mins = Math.round((b - a) / 60000)
  if (mins < 60) return `${Math.max(1, mins)}min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h < 48) return m > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`
  const dias = Math.floor(h / 24)
  const restoH = h % 24
  return restoH > 0 ? `${dias}d ${restoH}h` : `${dias}d`
}

export function rotuloInicioTarefa(
  iniciadaEm: string | null | undefined,
  porNome?: string | null
): string | null {
  const quando = formatarDataHoraCurta(iniciadaEm)
  if (!quando) return null
  return porNome ? `Iniciada em ${quando} por ${porNome}` : `Iniciada em ${quando}`
}

export function rotuloConclusaoTarefa(
  concluidaEm: string | null | undefined,
  iniciadaEm?: string | null
): string | null {
  const quando = formatarDataHoraCurta(concluidaEm)
  if (!quando) return null
  const dur = formatarDuracao(iniciadaEm, concluidaEm)
  return dur ? `Concluída em ${quando} · levou ${dur}` : `Concluída em ${quando}`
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
