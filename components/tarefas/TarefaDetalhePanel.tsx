'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Clock,
  EyeOff,
  Lock,
  Send,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react'
import { TarefaChecklist } from '@/components/tarefas/TarefaChecklist'
import { MembroMultiSelect, type MembroOpt } from '@/components/tarefas/MembroMultiSelect'
import {
  PRIORIDADE_ROTULO,
  STATUS_COR,
  STATUS_ROTULO,
  TASK_PRIORIDADES,
  TASK_STATUS,
  TASK_TIPOS,
  TIPO_TAREFA_ROTULO,
  formatarDataHoraCurta,
  formatarDuracao,
  rotuloConclusaoTarefa,
  rotuloInicioTarefa,
  type TaskCommentRow,
  type TaskEventRow,
  type TaskPrioridade,
  type TaskRow,
  type TaskStatus,
  type TaskTipo,
  type TaskVisibilidade,
} from '@/lib/tasks'

type ClienteOpt = { id: string; name: string }
type AgenteOpt = { key: string; nome: string }

type Props = {
  tarefa: TaskRow
  isLight: boolean
  userId: string | null
  officeId: string | null
  podeAtribuir: boolean
  isDono: boolean
  membros: MembroOpt[]
  clientes: ClienteOpt[]
  agentes: AgenteOpt[]
  onClose: () => void
  onUpdate: (id: string, patch: Record<string, unknown>) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onOpenProfile: (id: string) => void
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
  agentes,
  onClose,
  onUpdate,
  onDelete,
  onOpenProfile,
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
  const [delegarAberto, setDelegarAberto] = useState(false)
  const [tituloEdit, setTituloEdit] = useState(tarefaInicial.titulo)
  const [descEdit, setDescEdit] = useState(tarefaInicial.descricao || '')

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

  const souCriador = userId === tarefa.criado_por

  const carregarExtra = useCallback(async () => {
    setLoadingExtra(true)
    const res = await fetch(`/api/tarefas/${tarefaInicial.id}?${officeQuery}`)
    if (res.ok) {
      const j = await res.json()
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
      if (j.tarefa?.titulo) setTituloEdit(j.tarefa.titulo)
      if (j.tarefa) setDescEdit(j.tarefa.descricao || '')
    }
    setLoadingExtra(false)
  }, [tarefaInicial.id, officeQuery])

  useEffect(() => {
    setTarefa(tarefaInicial)
    setTituloEdit(tarefaInicial.titulo)
    setDescEdit(tarefaInicial.descricao || '')
    void carregarExtra()
  }, [tarefaInicial, carregarExtra])

  async function patch(p: Record<string, unknown>) {
    await onUpdate(tarefa.id, p)
    setTarefa((t) => ({ ...t, ...p } as TaskRow))
    void carregarExtra()
  }

  async function salvarTitulo() {
    const t = tituloEdit.trim()
    if (!t || t === tarefa.titulo) return
    await patch({ titulo: t })
  }

  async function salvarDesc() {
    if ((descEdit || '') === (tarefa.descricao || '')) return
    await patch({ descricao: descEdit || null })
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
    <div
      className="fixed inset-0 z-50 flex justify-end"
      style={{ background: 'rgba(0,0,0,0.45)' }}
      onClick={onClose}
    >
      <div
        className="h-full w-full md:w-[720px] max-w-full overflow-y-auto shadow-2xl"
        style={{
          background: isLight ? '#fff' : '#141410',
          borderLeft: '1px solid rgba(212,175,55,0.25)',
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
            <input
              value={tituloEdit}
              onChange={(e) => setTituloEdit(e.target.value)}
              onBlur={() => void salvarTitulo()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void salvarTitulo()
                }
              }}
              className="w-full text-xl font-bold bg-transparent outline-none"
              style={{ color: text }}
            />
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
          {/* Campos principais */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: muted }}>
                Tipo
              </label>
              <select
                value={tarefa.tipo_tarefa}
                onChange={(e) => void patch({ tipo_tarefa: e.target.value as TaskTipo })}
                className="w-full text-sm rounded-xl px-3 py-2"
                style={fieldStyle}
              >
                {TASK_TIPOS.map((t) => (
                  <option key={t} value={t}>
                    {TIPO_TAREFA_ROTULO[t]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: muted }}>
                Prioridade
              </label>
              <select
                value={tarefa.prioridade}
                onChange={(e) => void patch({ prioridade: e.target.value as TaskPrioridade })}
                className="w-full text-sm rounded-xl px-3 py-2"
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
              <label className="block text-[11px] font-semibold mb-1" style={{ color: muted }}>
                Prazo
              </label>
              <input
                type="date"
                value={tarefa.prazo || ''}
                onChange={(e) => void patch({ prazo: e.target.value || null })}
                className="w-full text-sm rounded-xl px-3 py-2"
                style={fieldStyle}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: muted }}>
                Cliente
              </label>
              <select
                value={tarefa.cliente_id || ''}
                onChange={(e) => void patch({ cliente_id: e.target.value || null })}
                className="w-full text-sm rounded-xl px-3 py-2"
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
            {tarefa.tipo_tarefa === 'peticao' && (
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold mb-1" style={{ color: muted }}>
                  Petição / agente
                </label>
                <select
                  value={tarefa.tipo_peticao || ''}
                  onChange={(e) => void patch({ tipo_peticao: e.target.value || null })}
                  className="w-full text-sm rounded-xl px-3 py-2"
                  style={fieldStyle}
                >
                  <option value="">Nenhum</option>
                  {agentes.map((a) => (
                    <option key={a.key} value={a.key}>
                      {a.nome}
                    </option>
                  ))}
                </select>
              </div>
            )}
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

          {/* Responsável */}
          <div>
            <div className="text-[11px] font-semibold mb-2" style={{ color: muted }}>
              Responsável
            </div>
            {podeAtribuir && officeId ? (
              <div className="space-y-2">
                <MembroMultiSelect
                  label=""
                  membros={membros}
                  selected={
                    tarefa.responsavel_ids?.length
                      ? tarefa.responsavel_ids
                      : [tarefa.responsavel_id]
                  }
                  onChange={(ids) => {
                    if (!ids.length && userId) ids = [userId]
                    void patch({ responsavel_ids: ids, responsavel_id: ids[0] })
                  }}
                  isLight={isLight}
                  euMesmoId={userId}
                />
                <button
                  type="button"
                  onClick={() => setDelegarAberto((v) => !v)}
                  className="text-[11px] font-bold inline-flex items-center gap-1"
                  style={{ color: '#D4AF37' }}
                >
                  <UserPlus size={12} /> Delegar para…
                </button>
                {delegarAberto && (
                  <div
                    className="rounded-xl p-3 space-y-1 max-h-40 overflow-y-auto"
                    style={{
                      background: isLight ? '#F8F8F8' : '#1a1a16',
                      border: isLight ? '1px solid #EDEDED' : '1px solid #333',
                    }}
                  >
                    {membros
                      .filter((m) => m.id !== tarefa.responsavel_id)
                      .map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-sm hover:opacity-80"
                          style={{ color: text }}
                          onClick={() => {
                            void patch({
                              responsavel_ids: [m.id],
                              responsavel_id: m.id,
                              delegar: true,
                            })
                            setDelegarAberto(false)
                          }}
                        >
                          <span
                            className="w-7 h-7 rounded-full flex items-center justify-center text-[9px] font-bold"
                            style={{
                              background: `linear-gradient(135deg, ${m.roleCor || '#D4AF37'}, #B8941F)`,
                              color: '#000',
                            }}
                          >
                            {iniciais(m.name)}
                          </span>
                          <span className="min-w-0">
                            <span className="block font-semibold truncate">{m.name}</span>
                            <span className="text-[10px]" style={{ color: muted }}>
                              {m.roleNome || 'Membro'}
                            </span>
                          </span>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold"
                  style={{
                    background: `linear-gradient(135deg, ${resp?.roleCor || '#D4AF37'}, #B8941F)`,
                    color: '#000',
                  }}
                >
                  {iniciais(userId === tarefa.responsavel_id ? 'Eu' : resp?.name)}
                </div>
                <div>
                  <div className="text-sm font-semibold" style={{ color: text }}>
                    {userId === tarefa.responsavel_id ? 'Eu' : resp?.name || '—'}
                  </div>
                  <div className="text-[10px]" style={{ color: muted }}>
                    {resp?.roleNome || 'Membro'}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Descrição */}
          <div>
            <label className="block text-[11px] font-semibold mb-1" style={{ color: muted }}>
              Descrição
            </label>
            <textarea
              value={descEdit}
              onChange={(e) => setDescEdit(e.target.value)}
              onBlur={() => void salvarDesc()}
              rows={5}
              className="w-full rounded-xl px-3 py-2.5 text-sm"
              style={fieldStyle}
              placeholder="Detalhes da tarefa…"
            />
          </div>

          {/* Checklist */}
          <div>
            <div className="text-[11px] font-semibold mb-2" style={{ color: muted }}>
              Checklist
            </div>
            <TarefaChecklist
              items={tarefa.checklist}
              isLight={isLight}
              onChange={(checklist) => void patch({ checklist })}
            />
          </div>

          {/* Anonimato / visibilidade — só criador */}
          {souCriador && officeId && (
            <div
              className="rounded-xl p-3 space-y-3"
              style={{
                background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.03)',
                border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)',
              }}
            >
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tarefa.ocultar_criador}
                  onChange={(e) => void patch({ ocultar_criador: e.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  <span className="text-sm font-semibold flex items-center gap-1" style={{ color: text }}>
                    <EyeOff size={13} /> Ocultar quem criou esta tarefa
                  </span>
                  <span className="block text-[11px]" style={{ color: muted }}>
                    Outros veem “Atribuída anonimamente”. CEO/Dono ainda audita no histórico.
                  </span>
                </span>
              </label>
              <div>
                <div className="text-[11px] font-semibold mb-1" style={{ color: muted }}>
                  Quem pode ver a tarefa
                </div>
                <select
                  value={tarefa.visibilidade}
                  onChange={(e) =>
                    void patch({
                      visibilidade: e.target.value as TaskVisibilidade,
                    })
                  }
                  className="w-full text-sm rounded-xl px-3 py-2"
                  style={fieldStyle}
                >
                  <option value="equipe">Toda a equipe</option>
                  <option value="responsavel">Só o responsável</option>
                </select>
              </div>
            </div>
          )}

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
