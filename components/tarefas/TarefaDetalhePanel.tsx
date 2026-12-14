'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, Clock, Lock, Pencil, Send, Trash2, X } from 'lucide-react'
import { MarpleModalPortal } from '@/components/ui/MarpleModalPortal'
import { TarefaChecklist } from '@/components/tarefas/TarefaChecklist'
import { type MembroOpt } from '@/components/tarefas/MembroMultiSelect'
import {
  PRIORIDADE_ROTULO,
  STATUS_COR,
  STATUS_ROTULO,
  TASK_STATUS,
  TIPO_TAREFA_ROTULO,
  formatarDataHoraCurta,
  formatarDuracao,
  rotuloConclusaoTarefa,
  rotuloInicioTarefa,
  type TaskCommentRow,
  type TaskEventRow,
  type TaskRow,
  type TaskStatus,
} from '@/lib/tasks'
import { fetchJson } from '@/lib/http'

type ClienteOpt = { id: string; name: string }

type Props = {
  tarefa: TaskRow
  isLight: boolean
  userId: string | null
  officeId: string | null
  podeAtribuir: boolean
  isDono: boolean
  membros: MembroOpt[]
  clientes: ClienteOpt[]
  onClose: () => void
  onUpdate: (id: string, patch: Record<string, unknown>) => Promise<boolean>
  onDelete: (id: string) => Promise<void>
  onOpenProfile: (id: string) => void
  onEdit: () => void
  officeQuery: string
}

function iniciais(nome: string | null | undefined) {
  if (!nome?.trim()) return '?'
  return nome
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

export function TarefaDetalhePanel({
  tarefa: tarefaInicial,
  isLight,
  userId,
  officeId,
  podeAtribuir,
  isDono,
  membros,
  clientes,
  onClose,
  onUpdate,
  onDelete,
  onOpenProfile,
  onEdit,
  officeQuery,
}: Props) {
  const [tarefa, setTarefa] = useState(tarefaInicial)
  const [eventos, setEventos] = useState<TaskEventRow[]>([])
  const [comentarios, setComentarios] = useState<TaskCommentRow[]>([])
  const [criadorLabel, setCriadorLabel] = useState<string | null>(null)
  const [criadorAnonimo, setCriadorAnonimo] = useState(false)
  const [loadingExtra, setLoadingExtra] = useState(true)
  const [comentario, setComentario] = useState('')
  const [enviandoComentario, setEnviandoComentario] = useState(false)

  const text = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const fieldStyle = {
    background: isLight ? '#F8F8F8' : '#1a1a16',
    color: text,
    border: isLight ? '1px solid #EDEDED' : '1px solid #333',
  }

  const membroMap = useMemo(() => {
    const m = new Map<string, MembroOpt>()
    for (const x of membros) m.set(x.id, x)
    return m
  }, [membros])

  const carregarExtra = useCallback(async () => {
    setLoadingExtra(true)
    const result = await fetchJson<{
      tarefa?: TaskRow
      eventos?: TaskEventRow[]
      comentarios?: TaskCommentRow[]
      criador?: { anonimo?: boolean; name?: string | null }
    }>(`/api/tarefas/${tarefaInicial.id}?${officeQuery}`, {
      friendlyError: 'Não foi possível carregar os detalhes da tarefa.',
    })
    if (result.ok) {
      const j = result.data
      if (j.tarefa) setTarefa(j.tarefa)
      setEventos((j.eventos || []) as TaskEventRow[])
      setComentarios((j.comentarios || []) as TaskCommentRow[])
      if (j.criador?.anonimo) {
        setCriadorAnonimo(true)
        setCriadorLabel(null)
      } else {
        setCriadorAnonimo(false)
        setCriadorLabel(j.criador?.name || null)
      }
    }
    setLoadingExtra(false)
  }, [tarefaInicial.id, officeQuery])

  const panelScrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setTarefa(tarefaInicial)
    void carregarExtra()
    const el = panelScrollRef.current
    if (el) {
      el.scrollTop = 0
      requestAnimationFrame(() => {
        el.scrollTop = 0
      })
    }
  }, [tarefaInicial, carregarExtra])

  async function patch(p: Record<string, unknown>) {
    await onUpdate(tarefa.id, p)
    setTarefa((t) => ({ ...t, ...p } as TaskRow))
    void carregarExtra()
  }

  async function enviarComentario() {
    if (!comentario.trim()) return
    setEnviandoComentario(true)
    const res = await fetch(`/api/tarefas/${tarefa.id}/comentarios?${officeQuery}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ corpo: comentario.trim() }),
    })
    setEnviandoComentario(false)
    if (res.ok) {
      setComentario('')
      void carregarExtra()
    }
  }

  function inserirMencao(m: MembroOpt) {
    const tag = `@${m.name || m.id}`
    setComentario((c) => (c ? `${c.trim()} ${tag} ` : `${tag} `))
  }

  const resp = membroMap.get(tarefa.responsavel_id)
  const inicioTxt = rotuloInicioTarefa(tarefa.iniciada_em)
  const conclusaoTxt = rotuloConclusaoTarefa(tarefa.concluida_em, tarefa.iniciada_em)
  const durCard = formatarDuracao(tarefa.iniciada_em, tarefa.concluida_em)

  return (
    <MarpleModalPortal open>
      <div
        className="marple-modal-overlay !items-stretch !justify-end !p-0"
        style={{ background: 'rgba(0,0,0,0.45)', backdropFilter: 'none', WebkitBackdropFilter: 'none' }}
        data-modal-open="true"
        onClick={onClose}
      >
      <div
        ref={panelScrollRef}
        className="h-full w-full md:w-[720px] max-w-full overflow-y-auto shadow-2xl"
        style={{
          background: isLight ? '#fff' : '#141410',
          borderLeft: '1px solid rgba(212,175,55,0.25)',
          maxHeight: '100dvh',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="sticky top-0 z-10 flex items-start justify-between gap-3 px-5 py-4"
          style={{
            background: isLight ? 'rgba(255,255,255,0.96)' : 'rgba(20,20,16,0.96)',
            borderBottom: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)',
            backdropFilter: 'blur(8px)',
          }}
        >
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold leading-snug" style={{ color: text }}>
              {tarefa.titulo}
            </h2>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              {tarefa.ocultar_criador && (
                <span className="text-[10px] font-bold" title="Anônima">
                  🕶 Anônima
                </span>
              )}
              {tarefa.visibilidade === 'responsavel' && (
                <span className="text-[10px] font-bold inline-flex items-center gap-1" style={{ color: muted }}>
                  <Lock size={10} /> Privada
                </span>
              )}
              <span className="text-[11px]" style={{ color: muted }}>
                {criadorAnonimo
                  ? 'Atribuída anonimamente'
                  : criadorLabel
                    ? `Criada por ${criadorLabel}`
                    : loadingExtra
                      ? '…'
                      : 'Criada'}
              </span>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-1">
            <X size={20} color={muted} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-5">
          <div
            className="rounded-xl p-4 space-y-3"
            style={{
              background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.03)',
              border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onEdit}
                className="btn-gold inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-bold"
              >
                <Pencil size={15} />
                Editar tarefa
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm" style={{ color: text }}>
              <div>
                <span className="text-[11px] font-semibold block mb-0.5" style={{ color: muted }}>
                  Tipo
                </span>
                {TIPO_TAREFA_ROTULO[tarefa.tipo_tarefa]}
              </div>
              <div>
                <span className="text-[11px] font-semibold block mb-0.5" style={{ color: muted }}>
                  Prioridade
                </span>
                {PRIORIDADE_ROTULO[tarefa.prioridade]}
              </div>
              <div className="flex items-start gap-1.5">
                <Calendar size={14} className="mt-0.5 shrink-0" color={muted} />
                <div>
                  <span className="text-[11px] font-semibold block mb-0.5" style={{ color: muted }}>
                    Prazo
                  </span>
                  {tarefa.prazo
                    ? new Date(`${tarefa.prazo.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR')
                    : 'Sem prazo'}
                </div>
              </div>
              <div>
                <span className="text-[11px] font-semibold block mb-0.5" style={{ color: muted }}>
                  Cliente
                </span>
                {tarefa.cliente_id
                  ? clientes.find((c) => c.id === tarefa.cliente_id)?.name || '—'
                  : 'Nenhum'}
              </div>
              <div className="sm:col-span-2">
                <span className="text-[11px] font-semibold block mb-0.5" style={{ color: muted }}>
                  Responsável
                </span>
                {userId === tarefa.responsavel_id ? 'Eu' : resp?.name || '—'}
                {(tarefa.responsavel_ids?.length || 0) > 1
                  ? ` (+${(tarefa.responsavel_ids?.length || 1) - 1})`
                  : ''}
              </div>
            </div>
            {tarefa.descricao?.trim() ? (
              <div>
                <span className="text-[11px] font-semibold block mb-1" style={{ color: muted }}>
                  Descrição
                </span>
                <p className="text-sm whitespace-pre-wrap" style={{ color: text }}>
                  {tarefa.descricao}
                </p>
              </div>
            ) : null}
            {tarefa.checklist.length > 0 ? (
              <div>
                <span className="text-[11px] font-semibold block mb-2" style={{ color: muted }}>
                  Checklist
                </span>
                <TarefaChecklist
                  items={tarefa.checklist}
                  isLight={isLight}
                  onChange={(checklist) => void patch({ checklist })}
                />
              </div>
            ) : null}
          </div>

          {/* Status */}
          <div>
            <div className="text-[11px] font-semibold mb-2" style={{ color: muted }}>
              Status
            </div>
            <div className="flex flex-wrap gap-2">
              {TASK_STATUS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => void patch({ status: st as TaskStatus })}
                  className="text-[11px] px-3 py-1.5 rounded-full font-bold"
                  style={{
                    background: tarefa.status === st ? `${STATUS_COR[st]}33` : 'transparent',
                    color: STATUS_COR[st],
                    border: `1px solid ${STATUS_COR[st]}55`,
                  }}
                >
                  {STATUS_ROTULO[st]}
                </button>
              ))}
            </div>
            <div className="mt-2 space-y-1 text-[11px]" style={{ color: muted }}>
              {inicioTxt && (
                <div className="flex items-center gap-1.5">
                  <Clock size={12} /> {inicioTxt}
                </div>
              )}
              {conclusaoTxt && (
                <div className="flex items-center gap-1.5">
                  <Clock size={12} /> {conclusaoTxt}
                </div>
              )}
              {!conclusaoTxt && durCard && tarefa.iniciada_em && (
                <div>Em andamento · {durCard} até agora</div>
              )}
            </div>
          </div>

          {/* Comentários */}
          <div>
            <div className="text-[11px] font-semibold mb-2" style={{ color: muted }}>
              Comentários
            </div>
            <div className="space-y-3 mb-3">
              {comentarios.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl px-3 py-2"
                  style={{
                    background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.03)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <button
                      type="button"
                      className="text-xs font-bold"
                      style={{ color: '#D4AF37', background: 'none', border: 'none', padding: 0 }}
                      onClick={() => onOpenProfile(c.autor_id)}
                    >
                      {c.autor_nome || 'Membro'}
                    </button>
                    <span className="text-[10px]" style={{ color: muted }}>
                      {formatarDataHoraCurta(c.created_at)}
                    </span>
                  </div>
                  <p className="text-sm whitespace-pre-wrap" style={{ color: text }}>
                    {c.corpo}
                  </p>
                </div>
              ))}
              {comentarios.length === 0 && !loadingExtra && (
                <p className="text-[11px]" style={{ color: muted }}>
                  Nenhum comentário ainda
                </p>
              )}
            </div>
            {officeId && membros.length > 0 && (
              <div className="flex flex-wrap gap-1 mb-2">
                {membros.slice(0, 8).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => inserirMencao(m)}
                    className="text-[10px] px-2 py-0.5 rounded-full"
                    style={{
                      background: isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)',
                      color: muted,
                    }}
                  >
                    @{m.name?.split(/\s+/)[0] || 'membro'}
                  </button>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <textarea
                value={comentario}
                onChange={(e) => setComentario(e.target.value)}
                rows={2}
                placeholder="Escreva um comentário… use @Nome para mencionar"
                className="flex-1 rounded-xl px-3 py-2 text-sm"
                style={fieldStyle}
              />
              <button
                type="button"
                disabled={enviandoComentario || !comentario.trim()}
                onClick={() => void enviarComentario()}
                className="btn-gold px-3 rounded-xl self-end"
                aria-label="Enviar"
              >
                <Send size={16} />
              </button>
            </div>
          </div>

          {/* Histórico */}
          <div>
            <div className="text-[11px] font-semibold mb-2" style={{ color: muted }}>
              Histórico de atividades
            </div>
            <div className="relative pl-4 space-y-3">
              <div
                className="absolute left-[5px] top-1 bottom-1 w-px"
                style={{ background: isLight ? '#EDEDED' : 'rgba(255,255,255,0.08)' }}
              />
              {eventos.map((ev) => {
                const mostrarAtor =
                  ev.actor_nome ||
                  (isDono && ev.actor_id ? membroMap.get(ev.actor_id)?.name : null)
                return (
                  <div key={ev.id} className="relative">
                    <span
                      className="absolute -left-4 top-1.5 w-2.5 h-2.5 rounded-full"
                      style={{ background: '#D4AF37' }}
                    />
                    <div className="text-sm" style={{ color: text }}>
                      {ev.mensagem || ev.tipo}
                    </div>
                    <div className="text-[10px]" style={{ color: muted }}>
                      {formatarDataHoraCurta(ev.created_at)}
                      {mostrarAtor && isDono && tarefa.ocultar_criador && ev.actor_id === tarefa.criado_por
                        ? ` · (auditoria: ${mostrarAtor})`
                        : ''}
                    </div>
                  </div>
                )
              })}
              {eventos.length === 0 && !loadingExtra && (
                <p className="text-[11px]" style={{ color: muted }}>
                  Sem eventos ainda
                </p>
              )}
            </div>
          </div>

          {tarefa.document_id && (
            <a
              href={`/documentos?id=${tarefa.document_id}`}
              className="text-sm inline-block"
              style={{ color: '#D4AF37' }}
            >
              Ver documento gerado
            </a>
          )}

          <div className="flex justify-end pt-2 pb-6">
            <button
              type="button"
              onClick={() => void onDelete(tarefa.id)}
              className="flex items-center gap-1 text-xs"
              style={{ color: '#EF4444' }}
            >
              <Trash2 size={14} /> Excluir
            </button>
          </div>
        </div>
      </div>
      </div>
    </MarpleModalPortal>
  )
}

/** Linha compacta de tempos para o card do quadro. */
export function TemposCard({
  t,
  muted,
}: {
  t: TaskRow
  muted: string
}) {
  const ini = formatarDataHoraCurta(t.iniciada_em)
  const fim = formatarDataHoraCurta(t.concluida_em)
  const dur = formatarDuracao(t.iniciada_em, t.concluida_em)
  if (!ini && !fim) return null
  return (
    <div className="text-[10px] mt-1.5 flex items-center gap-1" style={{ color: muted }}>
      <Clock size={10} />
      {fim && dur ? (
        <span>
          {fim} · {dur}
        </span>
      ) : ini ? (
        <span>Início {ini}</span>
      ) : null}
    </div>
  )
}

export function IconesPrivacidade({ t }: { t: TaskRow }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-[11px] shrink-0">
      {t.ocultar_criador && <span title="Anônima">🕶</span>}
      {t.visibilidade === 'responsavel' && <span title="Privada">🔒</span>}
    </span>
  )
}
