'use client'

import { useMemo, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  Users,
  X,
  UserPlus,
  LogOut,
  Trash2,
  Bell,
  BellOff,
  Camera,
  Pencil,
  Lock,
  Unlock,
  Image as ImageIcon,
} from 'lucide-react'
import {
  conversaEstaSilenciada,
  type ConversationWithDetails,
  type ConvMember,
} from '@/lib/chat'
import { PersonAvatar } from '@/components/avatar/PersonAvatar'
import {
  erroChatGrupo,
  rpcAdicionarMembros,
  rpcApagarConversa,
  rpcAtualizarGrupo,
  rpcExcluirGrupo,
  rpcFecharGrupo,
  rpcRemoverMembro,
  rpcSetSilenciada,
  silenciadaAteDeOpcao,
  type OpcaoSilencio,
  uploadFotoGrupo,
  uploadFundoGrupo,
} from '@/lib/chat-grupos'

type TeamMember = {
  id: string
  name: string
  cargo: string | null
  roleNome: string | null
  roleCor: string | null
  isOwner?: boolean
  logo_url: string | null
}

function Avatar({
  nome,
  logo,
  size = 36,
  cor,
  roleNome,
  isOwner,
  showRoleDot = true,
  surfaceColor = '#14120C',
}: {
  nome: string | null | undefined
  logo?: string | null
  size?: number
  cor?: string | null
  roleNome?: string | null
  isOwner?: boolean | null
  showRoleDot?: boolean
  surfaceColor?: string
}) {
  return (
    <PersonAvatar
      name={nome}
      src={logo}
      size={size}
      roleCor={cor}
      roleNome={roleNome}
      isOwner={isOwner}
      showRoleDot={showRoleDot}
      surfaceColor={surfaceColor}
    />
  )
}

export function ConversaInfoPainel({
  active,
  meId,
  team,
  officeId,
  supabase,
  isLight,
  text,
  muted,
  border,
  panelBg,
  surface,
  surfaceAlt,
  onClose,
  onRefresh,
  onLeftOrDeleted,
  onOpenMember,
  nomeExibir,
  cargoDe,
}: {
  active: ConversationWithDetails
  meId: string
  team: TeamMember[]
  officeId: string
  supabase: SupabaseClient
  isLight: boolean
  text: string
  muted: string
  border: string
  panelBg: string
  surface: string
  surfaceAlt: string
  onClose: () => void
  onRefresh: () => Promise<void>
  onLeftOrDeleted: () => void
  onOpenMember: (userId: string, el: HTMLElement) => void
  nomeExibir: (userId: string, fallback?: string | null) => string
  cargoDe: (userId: string, fallback?: string | null) => string
}) {
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [addBusca, setAddBusca] = useState('')
  const [addSel, setAddSel] = useState<string[]>([])
  const [editando, setEditando] = useState(false)
  const [editNome, setEditNome] = useState(active.name || '')
  const [editDesc, setEditDesc] = useState(active.description || '')
  const [silencioOpen, setSilencioOpen] = useState(false)
  const fotoRef = useRef<HTMLInputElement>(null)
  const fundoRef = useRef<HTMLInputElement>(null)
  const silenciada = conversaEstaSilenciada(active)

  const souAdmin = useMemo(
    () => active.members.some((m) => m.user_id === meId && m.role === 'admin'),
    [active.members, meId]
  )
  const isGroup = active.type === 'group'
  const isGeneral = active.type === 'general'
  const grupoGerenciavel = isGroup || isGeneral
  const membros: ConvMember[] = active.members.length
    ? active.members
    : team.map((t) => ({
        user_id: t.id,
        name: t.name,
        cargo: t.roleNome,
        logo_url: t.logo_url,
        role: 'member' as const,
      }))

  const candidatos = team.filter(
    (t) => t.id !== meId && !active.members.some((m) => m.user_id === t.id)
  )
  const candidatosFiltrados = candidatos.filter((t) => {
    const q = addBusca.trim().toLowerCase()
    if (!q) return true
    return t.name.toLowerCase().includes(q) || (t.roleNome || '').toLowerCase().includes(q)
  })

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setErro(null)
    try {
      await fn()
      await onRefresh()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha na operação.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="absolute inset-0 md:static md:inset-auto z-20 flex flex-col min-h-0 h-full w-full md:w-[340px] md:flex-shrink-0 border-l"
      style={{ background: panelBg, borderColor: border }}
      data-marple-fixed-actions
      data-conversa-info-painel
    >
      <div className="flex items-center gap-2 px-3 h-14 flex-shrink-0" style={{ borderBottom: `1px solid ${border}` }}>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center justify-center w-8 h-8 rounded-full"
          style={{ color: muted }}
          aria-label="Fechar"
        >
          <X size={18} />
        </button>
        <h3 className="text-[15px] font-semibold" style={{ color: text }}>
          {isGroup || isGeneral ? 'Dados do grupo' : 'Dados da conversa'}
        </h3>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        <div
          className="flex flex-col items-center pt-10 pb-6 px-4"
          style={{ borderBottom: `1px solid ${border}` }}
        >
          {/* Wrapper com folga para a foto inteira + botão da câmera não serem cortados pelo overflow */}
          <div
            className="relative flex-shrink-0"
            style={{ width: 100, height: 100 }}
          >
            <div className="absolute left-1/2 top-1 -translate-x-1/2">
              <Avatar
                nome={active.name || 'Grupo'}
                logo={active.photo_url || (active.type === 'private' ? active.members.find((m) => m.user_id !== meId)?.logo_url : null)}
                size={88}
                cor="#D4AF37"
                showRoleDot={active.type === 'private'}
                roleNome={
                  active.type === 'private'
                    ? team.find((x) => x.id === active.members.find((m) => m.user_id !== meId)?.user_id)?.roleNome
                    : null
                }
                isOwner={
                  active.type === 'private'
                    ? team.find((x) => x.id === active.members.find((m) => m.user_id !== meId)?.user_id)?.isOwner
                    : false
                }
                surfaceColor={panelBg}
              />
            </div>
            {isGroup && souAdmin && (
              <button
                type="button"
                disabled={busy}
                onClick={() => fotoRef.current?.click()}
                className="absolute bottom-0 right-0 w-8 h-8 rounded-full flex items-center justify-center z-[1]"
                style={{ background: '#D4AF37', color: '#1A1A1A' }}
                aria-label="Alterar foto"
              >
                <Camera size={14} />
              </button>
            )}
            <input
              ref={fotoRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                void run(async () => {
                  const url = await uploadFotoGrupo(supabase, officeId, file)
                  const { error } = await rpcAtualizarGrupo(supabase, {
                    conversationId: active.id,
                    photoUrl: url,
                  })
                  if (error) throw new Error(erroChatGrupo(error, 'Não foi possível atualizar a foto.'))
                })
              }}
            />
            <input
              ref={fundoRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                void run(async () => {
                  const path = await uploadFundoGrupo(supabase, active.id, file)
                  const { error } = await rpcAtualizarGrupo(supabase, {
                    conversationId: active.id,
                    fundoUrl: path,
                  })
                  if (error) throw new Error(erroChatGrupo(error, 'Não foi possível atualizar o fundo.'))
                })
              }}
            />
          </div>

          {editando && isGroup && souAdmin ? (
            <div className="w-full mt-3 space-y-2">
              <input
                value={editNome}
                onChange={(e) => setEditNome(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg outline-none"
                style={{ background: surface, color: text, border: `1px solid ${border}` }}
                placeholder="Nome do grupo"
              />
              <textarea
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                rows={2}
                className="w-full px-3 py-2 text-sm rounded-lg outline-none resize-none"
                style={{ background: surface, color: text, border: `1px solid ${border}` }}
                placeholder="Descrição (opcional)"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-gold flex-1 py-2 rounded-lg text-xs font-semibold"
                  disabled={busy || !editNome.trim()}
                  onClick={() =>
                    void run(async () => {
                      const { error } = await rpcAtualizarGrupo(supabase, {
                        conversationId: active.id,
                        name: editNome.trim(),
                        description: editDesc,
                      })
                      if (error) throw new Error(erroChatGrupo(error, 'Não foi possível salvar.'))
                      setEditando(false)
                    })
                  }
                >
                  Salvar
                </button>
                <button
                  type="button"
                  className="flex-1 py-2 rounded-lg text-xs"
                  style={{ border: `1px solid ${border}`, color: muted }}
                  onClick={() => {
                    setEditando(false)
                    setEditNome(active.name || '')
                    setEditDesc(active.description || '')
                  }}
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-3 text-lg font-semibold text-center flex items-center gap-2" style={{ color: text }}>
                {active.type === 'general' ? active.name || 'Geral do escritório' : active.name || 'Grupo'}
                {isGroup && souAdmin && (
                  <button
                    type="button"
                    aria-label="Editar nome"
                    onClick={() => {
                      setEditNome(active.name || '')
                      setEditDesc(active.description || '')
                      setEditando(true)
                    }}
                    style={{ color: muted }}
                  >
                    <Pencil size={14} />
                  </button>
                )}
              </div>
              {active.description && (
                <p className="text-sm mt-1 text-center whitespace-pre-wrap" style={{ color: muted }}>
                  {active.description}
                </p>
              )}
              <div className="text-sm mt-0.5" style={{ color: muted }}>
                {membros.length} participante{membros.length === 1 ? '' : 's'}
              </div>
            </>
          )}
        </div>

        {erro && (
          <div className="mx-4 mt-3 text-[11px] px-3 py-2 rounded-lg" style={{ color: '#F87171', background: 'rgba(239,68,68,0.1)' }}>
            {erro}
          </div>
        )}

        <div className="px-4 py-3 space-y-1" style={{ borderBottom: `1px solid ${border}` }}>
          {silenciada ? (
            <button
              type="button"
              disabled={busy}
              className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl text-sm text-left hover:bg-black/5"
              style={{ color: text }}
              onClick={() =>
                void run(async () => {
                  const { error } = await rpcSetSilenciada(supabase, active.id, null, meId)
                  if (error) throw new Error(erroChatGrupo(error, 'Não foi possível reativar o som.'))
                  setSilencioOpen(false)
                })
              }
            >
              <Bell size={16} />
              Reativar som
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={busy}
                className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl text-sm text-left hover:bg-black/5"
                style={{ color: text }}
                onClick={() => setSilencioOpen((v) => !v)}
              >
                <BellOff size={16} />
                Silenciar
              </button>
              {silencioOpen && (
                <div className="pl-8 pb-1 space-y-0.5">
                  {(
                    [
                      ['8h', 'Por 8 horas'],
                      ['1semana', 'Por 1 semana'],
                      ['sempre', 'Sempre'],
                    ] as [OpcaoSilencio, string][]
                  ).map(([op, label]) => (
                    <button
                      key={op}
                      type="button"
                      disabled={busy}
                      className="w-full text-left px-2 py-1.5 rounded-lg text-xs hover:bg-black/5"
                      style={{ color: muted }}
                      onClick={() =>
                        void run(async () => {
                          const { error } = await rpcSetSilenciada(
                            supabase,
                            active.id,
                            silenciadaAteDeOpcao(op),
                            meId
                          )
                          if (error)
                            throw new Error(erroChatGrupo(error, 'Não foi possível silenciar a conversa.'))
                          setSilencioOpen(false)
                        })
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          <button
            type="button"
            disabled={busy}
            className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl text-sm text-left hover:bg-black/5"
            style={{ color: text }}
            onClick={() => {
              if (
                !confirm(
                  'Apagar esta conversa só para você? As outras pessoas continuam vendo.'
                )
              )
                return
              void run(async () => {
                const { error } = await rpcApagarConversa(supabase, active.id, meId)
                if (error) throw new Error(erroChatGrupo(error, 'Não foi possível apagar a conversa.'))
                onLeftOrDeleted()
              })
            }}
          >
            <Trash2 size={16} />
            Apagar conversa
          </button>

          {isGroup && souAdmin && (
            <button
              type="button"
              disabled={busy}
              className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl text-sm text-left hover:bg-black/5"
              style={{ color: text }}
              onClick={() => {
                setAddOpen((v) => !v)
                setAddSel([])
                setAddBusca('')
              }}
            >
              <UserPlus size={16} />
              Adicionar participantes
            </button>
          )}

          {isGroup && souAdmin && (
            <button
              type="button"
              disabled={busy}
              className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl text-sm text-left hover:bg-black/5"
              style={{ color: text }}
              onClick={() => fundoRef.current?.click()}
            >
              <ImageIcon size={16} />
              {active.fundo_url ? 'Mudar imagem de fundo' : 'Definir imagem de fundo'}
            </button>
          )}

          {isGroup && souAdmin && active.fundo_url && (
            <button
              type="button"
              disabled={busy}
              className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl text-sm text-left hover:bg-black/5"
              style={{ color: muted }}
              onClick={() =>
                void run(async () => {
                  const { error } = await rpcAtualizarGrupo(supabase, {
                    conversationId: active.id,
                    clearFundo: true,
                  })
                  if (error) throw new Error(erroChatGrupo(error, 'Não foi possível remover o fundo.'))
                })
              }
            >
              Remover fundo
            </button>
          )}

          {isGroup && souAdmin && (
            <button
              type="button"
              disabled={busy}
              className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl text-sm text-left hover:bg-black/5"
              style={{ color: text }}
              onClick={() => {
                const fechar = !active.fechado
                if (
                  fechar &&
                  !confirm('Fechar o grupo? Só administradores poderão enviar mensagens.')
                )
                  return
                void run(async () => {
                  const { error } = await rpcFecharGrupo(supabase, active.id, fechar)
                  if (error)
                    throw new Error(
                      erroChatGrupo(
                        error,
                        fechar ? 'Não foi possível fechar o grupo.' : 'Não foi possível reabrir o grupo.'
                      )
                    )
                })
              }}
            >
              {active.fechado ? <Unlock size={16} /> : <Lock size={16} />}
              {active.fechado ? 'Reabrir grupo' : 'Fechar grupo'}
            </button>
          )}

          {isGroup && (
            <button
              type="button"
              disabled={busy}
              className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl text-sm text-left hover:bg-black/5"
              style={{ color: '#F87171' }}
              onClick={() => {
                if (!confirm('Sair do grupo?')) return
                void run(async () => {
                  const { error } = await rpcRemoverMembro(supabase, active.id, meId)
                  if (error) throw new Error(erroChatGrupo(error, 'Não foi possível sair do grupo.'))
                  onLeftOrDeleted()
                })
              }}
            >
              <LogOut size={16} />
              Sair do grupo
            </button>
          )}

          {isGroup && souAdmin && (
            <button
              type="button"
              disabled={busy}
              className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl text-sm text-left hover:bg-black/5"
              style={{ color: '#F87171' }}
              onClick={() => {
                if (!confirm('Excluir o grupo para todos? Esta ação não pode ser desfeita.')) return
                void run(async () => {
                  const { error } = await rpcExcluirGrupo(supabase, active.id)
                  if (error) throw new Error(erroChatGrupo(error, 'Não foi possível excluir o grupo.'))
                  onLeftOrDeleted()
                })
              }}
            >
              <Trash2 size={16} />
              Excluir grupo para todos
            </button>
          )}
        </div>

        {addOpen && isGroup && souAdmin && (
          <div className="px-4 py-3 space-y-2" style={{ borderBottom: `1px solid ${border}` }}>
            <div className="text-[11px] font-bold tracking-widest" style={{ color: muted }}>
              ADICIONAR
            </div>
            <input
              value={addBusca}
              onChange={(e) => setAddBusca(e.target.value)}
              placeholder="Buscar pessoas"
              className="w-full px-2 py-1.5 text-xs rounded-lg outline-none"
              style={{ background: surfaceAlt, color: text, border: `1px solid ${border}` }}
            />
            <div className="max-h-40 overflow-y-auto space-y-1">
              {candidatosFiltrados.length === 0 ? (
                <p className="text-xs" style={{ color: muted }}>
                  Ninguém disponível.
                </p>
              ) : (
                candidatosFiltrados.map((m) => {
                  const checked = addSel.includes(m.id)
                  return (
                    <label key={m.id} className="flex items-center gap-2 px-1 py-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setAddSel((prev) =>
                            checked ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                          )
                        }
                      />
                      <Avatar
                        nome={m.name}
                        logo={m.logo_url}
                        size={28}
                        cor={m.roleCor}
                        roleNome={m.roleNome}
                        isOwner={m.isOwner}
                        surfaceColor={panelBg}
                      />
                      <span className="text-xs truncate" style={{ color: text }}>
                        {m.name}
                      </span>
                    </label>
                  )
                })
              )}
            </div>
            <button
              type="button"
              disabled={busy || addSel.length === 0}
              className="btn-gold w-full py-2 rounded-lg text-xs font-semibold disabled:opacity-40"
              onClick={() =>
                void run(async () => {
                  const { error } = await rpcAdicionarMembros(supabase, active.id, addSel)
                  if (error) throw new Error(erroChatGrupo(error, 'Não foi possível adicionar.'))
                  setAddOpen(false)
                  setAddSel([])
                })
              }
            >
              Adicionar ({addSel.length})
            </button>
          </div>
        )}

        <div className="px-4 py-3">
          <div className="text-[11px] font-bold tracking-widest mb-2 flex items-center gap-2" style={{ color: muted }}>
            <Users size={12} /> PARTICIPANTES
          </div>
          <div className="space-y-1">
            {membros
              .slice()
              .sort((a, b) => {
                const ar = a.role === 'admin' ? 0 : 1
                const br = b.role === 'admin' ? 0 : 1
                if (ar !== br) return ar - br
                return nomeExibir(a.user_id, a.name).localeCompare(nomeExibir(b.user_id, b.name))
              })
              .map((m) => {
                const t = team.find((x) => x.id === m.user_id)
                const nome = nomeExibir(m.user_id, t?.name || m.name)
                const cargo = cargoDe(m.user_id, m.cargo)
                const isAdmin = m.role === 'admin'
                return (
                  <div key={m.user_id} className="relative">
                    <button
                      type="button"
                      onClick={(e) => onOpenMember(m.user_id, e.currentTarget)}
                      className="w-full flex items-center gap-3 p-2 rounded-xl text-left transition-colors hover:bg-black/5"
                      style={{
                        background: m.user_id === meId ? 'rgba(212,175,55,0.1)' : 'transparent',
                      }}
                    >
                      <Avatar
                        nome={nome}
                        logo={t?.logo_url || m.logo_url}
                        size={40}
                        cor={t?.roleCor}
                        roleNome={t?.roleNome || cargo}
                        isOwner={t?.isOwner}
                        surfaceColor={panelBg}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium truncate flex items-center gap-1.5" style={{ color: text }}>
                          <span className="truncate">
                            {nome}
                            {m.user_id === meId ? ' (você)' : ''}
                          </span>
                          {isAdmin && grupoGerenciavel && (
                            <span
                              className="flex-shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded"
                              style={{ background: 'rgba(212,175,55,0.2)', color: '#D4AF37' }}
                            >
                              Admin
                            </span>
                          )}
                        </div>
                        <div className="text-[12px] truncate" style={{ color: muted }}>
                          {cargo || 'Participante'}
                        </div>
                      </div>
                    </button>
                  </div>
                )
              })}
          </div>
          {isGeneral && (
            <p className="text-[10px] mt-3" style={{ color: muted }}>
              O Geral inclui todos do escritório e não pode ser excluído nem ter membros removidos.
            </p>
          )}
          {isGroup && souAdmin && (
            <p className="text-[10px] mt-3" style={{ color: muted }}>
              Toque em um participante para ver o cartão e gerenciar admin ou remoção.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
