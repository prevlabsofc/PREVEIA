'use client'

import { useEffect, useMemo, useState } from 'react'
import { Pencil, Scale, Briefcase } from 'lucide-react'
import { LargeModal } from '@/components/ui/LargeModal'
import { TarefaChecklist } from '@/components/tarefas/TarefaChecklist'
import { MembroMultiSelect, type MembroOpt } from '@/components/tarefas/MembroMultiSelect'
import {
  MODAL_FIELD_CLASS,
  MODAL_LABEL_CLASS,
  modalFormFieldStyle,
} from '@/lib/ui/modal-form'
import {
  FORM_ERROR_BORDER,
  FORM_ERROR_MSG,
  useSubmitValidation,
} from '@/lib/ui/form-validation'
import {
  PRIORIDADE_ROTULO,
  TASK_PRIORIDADES,
  type TaskChecklistItem,
  type TaskPrioridade,
  type TaskRow,
  type TaskTipo,
} from '@/lib/tasks'
import {
  TASK_BENEFICIOS,
  TASK_CATEGORIA_ROTULO,
  TASK_CATEGORIA_SUB,
  checklistPronto,
  isTaskCategoria,
  tituloAutomaticoTarefa,
  tipoTarefaDaCategoria,
  type TaskCategoria,
} from '@/lib/tarefas/checklists'

export type TarefaFormState = {
  titulo: string
  titulo_manual: boolean
  descricao: string
  categoria: TaskCategoria | ''
  beneficio: string
  responsavel_ids: string[]
  observador_ids: string[]
  prioridade: TaskPrioridade
  prazo: string
  cliente_id: string
  tipo_tarefa: TaskTipo
  tipo_peticao: string
  checklist: TaskChecklistItem[]
  /** Mantidos no estado/API; UI de privacidade removida. */
  ocultar_criador: boolean
  visibilidade: 'equipe' | 'responsavel'
}

export function taskRowToFormState(t: TaskRow): TarefaFormState {
  const cat =
    t.categoria === 'administrativo' || t.categoria === 'judicial'
      ? t.categoria
      : t.tipo_tarefa === 'administrativo'
        ? 'administrativo'
        : t.tipo_tarefa === 'peticao'
          ? 'judicial'
          : ''
  return {
    titulo: t.titulo,
    titulo_manual: true,
    descricao: t.descricao || '',
    categoria: cat,
    beneficio: t.beneficio || '',
    responsavel_ids: t.responsavel_ids?.length ? [...t.responsavel_ids] : [t.responsavel_id],
    observador_ids: [...(t.observador_ids || [])],
    prioridade: t.prioridade,
    prazo: t.prazo || '',
    cliente_id: t.cliente_id || '',
    tipo_tarefa: t.tipo_tarefa,
    tipo_peticao: t.tipo_peticao || '',
    checklist: [...(t.checklist || [])],
    ocultar_criador: false,
    visibilidade: 'equipe',
  }
}

export function emptyTarefaForm(userId: string | null): TarefaFormState {
  return {
    titulo: '',
    titulo_manual: false,
    descricao: '',
    categoria: '',
    beneficio: '',
    responsavel_ids: userId ? [userId] : [],
    observador_ids: [],
    prioridade: 'normal',
    prazo: '',
    cliente_id: '',
    tipo_tarefa: 'outro',
    tipo_peticao: '',
    checklist: [],
    ocultar_criador: false,
    visibilidade: 'equipe',
  }
}

type ClienteOpt = { id: string; name: string }

type Props = {
  open: boolean
  title?: string
  isLight: boolean
  form: TarefaFormState
  onChange: (updater: (f: TarefaFormState) => TarefaFormState) => void
  onClose: () => void
  onSubmit: () => void
  salvando: boolean
  dirty?: boolean
  membros: MembroOpt[]
  clientes: ClienteOpt[]
  officeId: string | null
  podeAtribuir: boolean
  userId: string | null
  onSalvarChecklistModelo?: () => void
  salvandoModelo?: boolean
}

export function NovaTarefaModal({
  open,
  title = 'Nova tarefa',
  isLight,
  form,
  onChange,
  onClose,
  onSubmit,
  salvando,
  dirty,
  membros,
  clientes,
  officeId,
  podeAtribuir,
  userId,
  onSalvarChecklistModelo,
  salvandoModelo,
}: Props) {
  const setForm = onChange
  const fieldStyle = modalFormFieldStyle(isLight)
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const text = isLight ? '#1E1E1E' : '#fff'
  const [editandoTitulo, setEditandoTitulo] = useState(false)
  const { submitted, setSubmitted, fieldRefs, trySubmit, asteriskColor } =
    useSubmitValidation()

  const clienteNome = useMemo(
    () => clientes.find((c) => c.id === form.cliente_id)?.name || '',
    [clientes, form.cliente_id],
  )

  const tituloGerado = useMemo(
    () =>
      tituloAutomaticoTarefa({
        categoria: form.categoria || null,
        beneficio: form.beneficio || null,
        clienteNome: clienteNome || null,
      }),
    [form.categoria, form.beneficio, clienteNome],
  )

  // Título automático enquanto não houver override manual
  useEffect(() => {
    if (form.titulo_manual) return
    if (!tituloGerado) return
    setForm((f) => (f.titulo === tituloGerado ? f : { ...f, titulo: tituloGerado }))
  }, [tituloGerado, form.titulo_manual, setForm])

  useEffect(() => {
    if (!open) return
    setSubmitted(false)
    setEditandoTitulo(false)
  }, [open, setSubmitted])

  async function carregarChecklist(
    cat: TaskCategoria,
    beneficio: string | null,
  ): Promise<TaskChecklistItem[]> {
    const pronto = checklistPronto(cat, beneficio)
    if (!officeId || !beneficio) return pronto
    try {
      const qs = new URLSearchParams({
        office_id: officeId,
        categoria: cat,
        beneficio,
      })
      const res = await fetch(`/api/tarefas/checklist-modelo?${qs}`)
      if (!res.ok) return pronto
      const j = await res.json()
      const itens = j?.modelo?.itens as TaskChecklistItem[] | undefined
      if (Array.isArray(itens) && itens.length > 0) return itens
    } catch {
      /* usa pronto */
    }
    return pronto
  }

  function escolherCategoria(cat: TaskCategoria) {
    setForm((f) => ({
      ...f,
      categoria: cat,
      tipo_tarefa: tipoTarefaDaCategoria(cat),
      titulo_manual: false,
    }))
    void (async () => {
      const beneficio = form.beneficio || null
      const checklist = await carregarChecklist(cat, beneficio)
      setForm((f) => (f.categoria === cat ? { ...f, checklist } : f))
    })()
  }

  function escolherBeneficio(beneficio: string) {
    setForm((f) => ({
      ...f,
      beneficio,
      titulo_manual: false,
    }))
    void (async () => {
      const cat = isTaskCategoria(form.categoria) ? form.categoria : null
      if (!cat) return
      const checklist = await carregarChecklist(cat, beneficio)
      setForm((f) => (f.beneficio === beneficio ? { ...f, checklist } : f))
    })()
  }

  function handleSubmit() {
    if (!trySubmit({ categoria: form.categoria, beneficio: form.beneficio })) return
    if (!form.titulo.trim()) {
      setSubmitted(true)
      return
    }
    onSubmit()
  }

  const cardBase = (ativo: boolean) => ({
    background: ativo
      ? isLight
        ? 'rgba(212,175,55,0.12)'
        : 'rgba(212,175,55,0.15)'
      : isLight
        ? '#F8F8F8'
        : 'rgba(255,255,255,0.03)',
    border: ativo
      ? '1.5px solid #D4AF37'
      : isLight
        ? '1px solid #EDEDED'
        : '1px solid rgba(255,255,255,0.08)',
    color: text,
  })

  return (
    <LargeModal
      open={open}
      onClose={onClose}
      title={title}
      isLight={isLight}
      dirty={dirty}
      footer={(requestClose) => (
        <>
          <button
            type="button"
            onClick={requestClose}
            className="h-11 rounded-xl px-5 text-sm font-medium transition-colors hover:bg-white/5"
            style={{ color: muted }}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={salvando}
            onClick={handleSubmit}
            className="btn-gold h-11 rounded-xl px-6 text-sm disabled:opacity-50"
          >
            {salvando ? 'Salvando…' : title === 'Editar tarefa' ? 'Salvar tarefa' : 'Criar tarefa'}
          </button>
        </>
      )}
    >
      <div className="tarefa-form-grid">
        <div className="tf-col-main">
          <div className="tf-order-1 space-y-3">
            <div ref={(el) => { fieldRefs.current.categoria = el }}>
              <label className={MODAL_LABEL_CLASS}>
                Tipo{' '}
                <span style={{ color: asteriskColor(form.categoria) }}>*</span>
              </label>
              <div
                className="grid grid-cols-2 gap-3 mt-1"
                style={
                  submitted && !form.categoria
                    ? { borderRadius: 12, outline: '1.5px solid #EF4444', outlineOffset: 4 }
                    : undefined
                }
              >
                {(['administrativo', 'judicial'] as TaskCategoria[]).map((cat) => {
                  const ativo = form.categoria === cat
                  const Icon = cat === 'judicial' ? Scale : Briefcase
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => escolherCategoria(cat)}
                      className="rounded-xl px-4 py-4 text-left transition-colors"
                      style={cardBase(ativo)}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <Icon size={16} color="#D4AF37" />
                        <span className="text-sm font-bold">{TASK_CATEGORIA_ROTULO[cat]}</span>
                      </div>
                      <span className="text-[11px]" style={{ color: muted }}>
                        {TASK_CATEGORIA_SUB[cat]}
                      </span>
                    </button>
                  )
                })}
              </div>
              {submitted && !form.categoria && (
                <p className="text-[11px] mt-1" style={{ color: '#EF4444' }}>
                  Selecione o tipo de tarefa
                </p>
              )}
            </div>

            <div ref={(el) => { fieldRefs.current.beneficio = el }}>
              <label className={MODAL_LABEL_CLASS}>
                Benefício{' '}
                <span style={{ color: asteriskColor(form.beneficio) }}>*</span>
              </label>
              <select
                value={form.beneficio}
                onChange={(e) => escolherBeneficio(e.target.value)}
                className={MODAL_FIELD_CLASS}
                style={{
                  ...fieldStyle,
                  border:
                    submitted && !form.beneficio
                      ? FORM_ERROR_BORDER
                      : (fieldStyle as { border?: string }).border,
                }}
                disabled={!form.categoria}
              >
                <option value="">Selecione o benefício</option>
                {TASK_BENEFICIOS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
              {submitted && !form.beneficio && (
                <p className="text-[11px] mt-1" style={{ color: '#EF4444' }}>
                  {FORM_ERROR_MSG}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className={MODAL_LABEL_CLASS} style={{ marginBottom: 0 }}>
                  Título
                </span>
                {!editandoTitulo && (
                  <button
                    type="button"
                    onClick={() => setEditandoTitulo(true)}
                    className="p-0.5 rounded"
                    style={{ color: muted }}
                    title="Editar título"
                    aria-label="Editar título"
                  >
                    <Pencil size={12} />
                  </button>
                )}
              </div>
              {editandoTitulo ? (
                <input
                  value={form.titulo}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      titulo: e.target.value,
                      titulo_manual: true,
                    }))
                  }
                  onBlur={() => {
                    if (!form.titulo.trim() && tituloGerado) {
                      setForm((f) => ({
                        ...f,
                        titulo: tituloGerado,
                        titulo_manual: false,
                      }))
                      setEditandoTitulo(false)
                    }
                  }}
                  className={MODAL_FIELD_CLASS}
                  style={fieldStyle}
                  autoFocus
                />
              ) : (
                <p className="text-sm leading-snug px-1" style={{ color: muted }}>
                  {form.titulo || tituloGerado || 'Escolha o tipo, o benefício e o cliente'}
                </p>
              )}
            </div>
          </div>

          <div className="tf-order-2">
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className={MODAL_LABEL_CLASS} style={{ marginBottom: 0 }}>
                Checklist
              </div>
              {officeId && onSalvarChecklistModelo && form.categoria && form.beneficio && (
                <button
                  type="button"
                  onClick={onSalvarChecklistModelo}
                  disabled={salvandoModelo || form.checklist.length === 0}
                  className="text-[11px] font-semibold"
                  style={{ color: '#D4AF37', opacity: salvandoModelo ? 0.6 : 1 }}
                >
                  {salvandoModelo ? 'Salvando…' : 'Salvar como checklist do escritório'}
                </button>
              )}
            </div>
            <TarefaChecklist
              items={form.checklist}
              isLight={isLight}
              onChange={(checklist) => setForm((f) => ({ ...f, checklist }))}
              allowReorder
            />
          </div>

          <div className="tf-order-3">
            <label className={MODAL_LABEL_CLASS}>Descrição (opcional)</label>
            <textarea
              placeholder="Observações curtas"
              value={form.descricao}
              onChange={(e) => setForm((f) => ({ ...f, descricao: e.target.value }))}
              rows={3}
              className={MODAL_FIELD_CLASS}
              style={fieldStyle}
            />
          </div>
        </div>

        <div className="tf-col-side">
          <div className="tf-order-4">
            <MembroMultiSelect
              label="Responsável"
              membros={membros}
              selected={form.responsavel_ids}
              onChange={(ids) => setForm((f) => ({ ...f, responsavel_ids: ids }))}
              isLight={isLight}
              euMesmoId={userId}
              soEu={!podeAtribuir || !officeId}
            />
          </div>

          {podeAtribuir && officeId && (
            <div className="tf-order-5">
              <MembroMultiSelect
                label="Acompanhar (opcional)"
                membros={membros.filter((m) => !form.responsavel_ids.includes(m.id))}
                selected={form.observador_ids}
                onChange={(ids) => setForm((f) => ({ ...f, observador_ids: ids }))}
                isLight={isLight}
                euMesmoId={userId}
                placeholder="Buscar observador…"
              />
            </div>
          )}

          <div className="tf-order-6 grid grid-cols-2 gap-4">
            <div>
              <label className={MODAL_LABEL_CLASS}>Prioridade</label>
              <select
                value={form.prioridade}
                onChange={(e) =>
                  setForm((f) => ({ ...f, prioridade: e.target.value as TaskPrioridade }))
                }
                className={MODAL_FIELD_CLASS}
                style={fieldStyle}
              >
                {TASK_PRIORIDADES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORIDADE_ROTULO[p]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={MODAL_LABEL_CLASS}>Prazo</label>
              <input
                type="date"
                value={form.prazo}
                onChange={(e) => setForm((f) => ({ ...f, prazo: e.target.value }))}
                className={MODAL_FIELD_CLASS}
                style={fieldStyle}
              />
            </div>
          </div>

          <div className="tf-order-7">
            <label className={MODAL_LABEL_CLASS}>Cliente</label>
            <select
              value={form.cliente_id}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  cliente_id: e.target.value,
                  titulo_manual: false,
                }))
              }
              className={MODAL_FIELD_CLASS}
              style={fieldStyle}
            >
              <option value="">Nenhum</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </LargeModal>
  )
}
