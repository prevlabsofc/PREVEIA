'use client'

import { LargeModal } from '@/components/ui/LargeModal'
import { AppCheckbox, AppCheckboxMuted } from '@/components/ui/AppCheckbox'
import { TarefaChecklist } from '@/components/tarefas/TarefaChecklist'
import { MembroMultiSelect, type MembroOpt } from '@/components/tarefas/MembroMultiSelect'
import {
  MODAL_FIELD_CLASS,
  MODAL_LABEL_CLASS,
  modalFormFieldStyle,
} from '@/lib/ui/modal-form'
import {
  PRIORIDADE_ROTULO,
  TASK_PRIORIDADES,
  TASK_TIPOS,
  TIPO_TAREFA_ROTULO,
  novoChecklistItem,
  type TaskChecklistItem,
  type TaskPrioridade,
  type TaskRow,
  type TaskTipo,
} from '@/lib/tasks'

export type TarefaFormState = {
  titulo: string
  descricao: string
  responsavel_ids: string[]
  observador_ids: string[]
  prioridade: TaskPrioridade
  prazo: string
  cliente_id: string
  tipo_tarefa: TaskTipo
  tipo_peticao: string
  checklist: TaskChecklistItem[]
  ocultar_criador: boolean
  visibilidade: 'equipe' | 'responsavel'
}

export function taskRowToFormState(t: TaskRow): TarefaFormState {
  return {
    titulo: t.titulo,
    descricao: t.descricao || '',
    responsavel_ids: t.responsavel_ids?.length ? [...t.responsavel_ids] : [t.responsavel_id],
    observador_ids: [...(t.observador_ids || [])],
    prioridade: t.prioridade,
    prazo: t.prazo || '',
    cliente_id: t.cliente_id || '',
    tipo_tarefa: t.tipo_tarefa,
    tipo_peticao: t.tipo_peticao || '',
    checklist: [...(t.checklist || [])],
    ocultar_criador: Boolean(t.ocultar_criador),
    visibilidade: t.visibilidade === 'responsavel' ? 'responsavel' : 'equipe',
  }
}

type AgenteOpt = { key: string; nome: string }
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
  agentes: AgenteOpt[]
  officeId: string | null
  podeAtribuir: boolean
  userId: string | null
  /** Em edição, só o criador altera anonimato/visibilidade. */
  podeEditarPrivacidade?: boolean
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
  agentes,
  officeId,
  podeAtribuir,
  userId,
  podeEditarPrivacidade = true,
}: Props) {
  const setForm = onChange
  const fieldStyle = modalFormFieldStyle(isLight)
  const muted = isLight ? '#5E5E5E' : '#9ca3af'

  const privacyBlock = officeId && podeEditarPrivacidade ? (
    <div
      className="tf-order-10 space-y-4 rounded-xl p-4"
      style={{
        background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.03)',
        border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)',
      }}
    >
      <AppCheckbox
        isLight={isLight}
        checked={form.ocultar_criador}
        onChange={(ocultar_criador) => setForm((f) => ({ ...f, ocultar_criador }))}
      >
        <span className="block font-semibold">Ocultar quem criou esta tarefa</span>
        <AppCheckboxMuted isLight={isLight}>Outros veem “Atribuída anonimamente”</AppCheckboxMuted>
      </AppCheckbox>
      <div>
        <label className={MODAL_LABEL_CLASS}>Quem pode ver a tarefa</label>
        <select
          value={form.visibilidade}
          onChange={(e) =>
            setForm((f) => ({
              ...f,
              visibilidade: e.target.value as 'equipe' | 'responsavel',
            }))
          }
          className={MODAL_FIELD_CLASS}
          style={fieldStyle}
        >
          <option value="equipe">Toda a equipe</option>
          <option value="responsavel">Só o responsável</option>
        </select>
      </div>
    </div>
  ) : null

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
            disabled={salvando || !form.titulo.trim()}
            onClick={onSubmit}
            className="btn-gold h-11 rounded-xl px-6 text-sm"
          >
            {salvando ? 'Salvando…' : title === 'Editar tarefa' ? 'Salvar tarefa' : 'Criar tarefa'}
          </button>
        </>
      )}
    >
      <div className="tarefa-form-grid">
        <div className="tf-col-main">
          <div className="tf-order-1">
            <label className={MODAL_LABEL_CLASS}>Título *</label>
            <input
              placeholder="Título"
              value={form.titulo}
              onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
              className={MODAL_FIELD_CLASS}
              style={fieldStyle}
            />
          </div>
          <div className="tf-order-2">
            <label className={MODAL_LABEL_CLASS}>Descrição</label>
            <textarea
              placeholder="Descrição"
              value={form.descricao}
              onChange={(e) => setForm((f) => ({ ...f, descricao: e.target.value }))}
              rows={6}
              className={MODAL_FIELD_CLASS}
              style={fieldStyle}
            />
          </div>
          <div className="tf-order-3">
            <div className={MODAL_LABEL_CLASS}>Checklist</div>
            <TarefaChecklist
              items={form.checklist}
              isLight={isLight}
              onChange={(checklist) => setForm((f) => ({ ...f, checklist }))}
            />
            {form.tipo_tarefa === 'peticao' && form.cliente_id && form.tipo_peticao && (
              <button
                type="button"
                className="mt-2 text-[11px] font-semibold"
                style={{ color: muted }}
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    checklist: f.checklist.some((i) => i.texto.toLowerCase().includes('gerar peti'))
                      ? f.checklist
                      : [...f.checklist, novoChecklistItem('Gerar petição')],
                  }))
                }
              >
                + Incluir “Gerar petição”
              </button>
            )}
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

          <div className="tf-order-6">
            <label className={MODAL_LABEL_CLASS}>Tipo de tarefa</label>
            <select
              value={form.tipo_tarefa}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  tipo_tarefa: e.target.value as TaskTipo,
                  tipo_peticao: e.target.value === 'peticao' ? f.tipo_peticao : '',
                }))
              }
              className={MODAL_FIELD_CLASS}
              style={fieldStyle}
            >
              {TASK_TIPOS.map((t) => (
                <option key={t} value={t}>
                  {TIPO_TAREFA_ROTULO[t]}
                </option>
              ))}
            </select>
          </div>

          {form.tipo_tarefa === 'peticao' && (
            <div className="tf-order-7">
              <label className={MODAL_LABEL_CLASS}>Tipo de petição / agente</label>
              <select
                value={form.tipo_peticao}
                onChange={(e) => setForm((f) => ({ ...f, tipo_peticao: e.target.value }))}
                className={MODAL_FIELD_CLASS}
                style={fieldStyle}
              >
                <option value="">Selecione (opcional)</option>
                {agentes.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.nome}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="tf-order-8 grid grid-cols-2 gap-4">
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

          <div className="tf-order-9">
            <label className={MODAL_LABEL_CLASS}>Cliente (opcional)</label>
            <select
              value={form.cliente_id}
              onChange={(e) => setForm((f) => ({ ...f, cliente_id: e.target.value }))}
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

          {privacyBlock}
        </div>
      </div>
    </LargeModal>
  )
}