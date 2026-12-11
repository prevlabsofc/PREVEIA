'use client'
import { showToast } from '@/lib/ui/toast'

import { useEffect, useState, type CSSProperties } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useRouter } from 'next/navigation'
import {
  Check,
  Loader2,
  Mail,
  MessageSquare,
  Presentation,
  Trash2,
  User,
  X,
} from 'lucide-react'
import { RoleTag } from '@/components/institucional/RoleTag'
import { MembroApresentacaoView } from '@/components/institucional/MembroApresentacaoView'
import {
  PERMISSAO_KEYS,
  PERMISSOES,
  type OfficeRoleRow,
  type PermissaoKey,
  type PermissionOverrides,
} from '@/lib/permissions/can'
import { carregarOverridesMembro } from '@/lib/permissions/office-roles'
import { iniciaisNome, nomeExibicao } from '@/lib/nome-exibicao'

export type MembroPerfil = {
  lawyer_id: string
  name: string
  display_name: string | null
  email: string
  whatsapp?: string | null
  selfie_url?: string | null
  logo_url?: string | null
  oab_number: string
  oab_uf: string
  oabs?: { numero: string; uf: string; principal?: boolean }[]
  role: 'dono' | 'advogado'
  role_id: string | null
  role_nome?: string | null
  role_cor?: string | null
  joined_at?: string | null
  office_nome?: string | null
  team_name?: string | null
}

type Stats = {
  tarefasAbertas: number
  tarefasConcluidas: number
  peticoesMes: number
}

type OverrideState = 'inherit' | 'allow' | 'deny'

type Props = {
  open: boolean
  onClose: () => void
  membro: MembroPerfil | null
  supabase: SupabaseClient
  officeId: string
  meId: string
  isDono: boolean
  roles: OfficeRoleRow[]
  isLight: boolean
  officeName: string
  onChanged: () => void
  /** CEO/Dono, Gestor ou a própria pessoa — default: só self/dono */
  podeApresentar?: boolean
  /** Self ou dono — WhatsApp/e-mail sensíveis */
  podeVerContatoSensivel?: boolean
}

function toOverrideState(
  key: PermissaoKey,
  overrides: PermissionOverrides,
): OverrideState {
  if (!Object.prototype.hasOwnProperty.call(overrides, key)) return 'inherit'
  return overrides[key] ? 'allow' : 'deny'
}

export function MembroPerfilPanel({
  open,
  onClose,
  membro,
  supabase,
  officeId,
  meId,
  isDono,
  roles,
  isLight,
  officeName,
  onChanged,
  podeApresentar: podeApresentarProp,
  podeVerContatoSensivel: podeVerContatoProp,
}: Props) {
  const router = useRouter()
  const [stats, setStats] = useState<Stats>({
    tarefasAbertas: 0,
    tarefasConcluidas: 0,
    peticoesMes: 0,
  })
  const [displayDraft, setDisplayDraft] = useState('')
  const [savingName, setSavingName] = useState(false)
  const [roleId, setRoleId] = useState('')
  const [overrides, setOverrides] = useState<PermissionOverrides>({})
  const [savingOverride, setSavingOverride] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)
  const [apresentar, setApresentar] = useState(false)

  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const inputStyle: CSSProperties = {
    height: 40,
    background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.04)',
    border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.08)',
    color: title,
  }

  useEffect(() => {
    if (!open || !membro) return
    setDisplayDraft(
      membro.display_name ||
        nomeExibicao({
          display_name: membro.display_name,
          name: membro.name,
          email: membro.email,
          office_name: officeName,
        }),
    )
    setRoleId(membro.role_id || '')
    void carregarOverridesMembro(supabase, officeId, membro.lawyer_id).then(setOverrides)

    const inicioMes = new Date()
    inicioMes.setDate(1)
    inicioMes.setHours(0, 0, 0, 0)

    void (async () => {
      const [prazos, docs] = await Promise.all([
        supabase
          .from('prazos')
          .select('id, concluido, status')
          .eq('assigned_lawyer_id', membro.lawyer_id),
        supabase
          .from('documents')
          .select('id', { count: 'exact', head: true })
          .eq('lawyer_id', membro.lawyer_id)
          .gte('created_at', inicioMes.toISOString()),
      ])

      const rows = prazos.data || []
      const concluidas = rows.filter(
        (p) => p.concluido === true || String(p.status || '').toLowerCase() === 'concluido',
      ).length
      setStats({
        tarefasAbertas: Math.max(0, rows.length - concluidas),
        tarefasConcluidas: concluidas,
        peticoesMes: docs.count || 0,
      })
    })()
  }, [open, membro, officeId, officeName, supabase])

  if (!open || !membro) return null

  const nome = nomeExibicao({
    display_name: membro.display_name,
    name: membro.name,
    email: membro.email,
    office_name: officeName,
  })
  const foto = membro.selfie_url || membro.logo_url
  const cargo = roles.find((r) => r.id === (roleId || membro.role_id))
  const isSelf = membro.lawyer_id === meId
  const podeVerContato = podeVerContatoProp ?? (isSelf || isDono)
  const podeApresentar = podeApresentarProp ?? (isSelf || isDono)

  async function salvarDisplayName() {
    if (!isDono || !membro) return
    setSavingName(true)
    const valor = displayDraft.trim() || null
    const { error } = await supabase
      .from('office_members')
      .update({ display_name: valor })
      .eq('office_id', officeId)
      .eq('lawyer_id', membro.lawyer_id)
    setSavingName(false)
    if (error) {
      showToast(error.message)
      return
    }
    onChanged()
  }

  async function trocarCargo(nextRoleId: string) {
    if (!isDono || !membro) return
    const role = roles.find((r) => r.id === nextRoleId)
    if (!role) return
    const memberRole = role.is_system ? 'dono' : 'advogado'
    if (membro.role === 'dono' && memberRole !== 'dono') {
      const { count } = await supabase
        .from('office_members')
        .select('*', { count: 'exact', head: true })
        .eq('office_id', officeId)
        .eq('role', 'dono')
      if ((count || 0) <= 1) {
        showToast('Não é possível remover o único dono do escritório.')
        return
      }
    }
    setRoleId(nextRoleId)
    const { error } = await supabase
      .from('office_members')
      .update({ role_id: nextRoleId, role: memberRole })
      .eq('office_id', officeId)
      .eq('lawyer_id', membro.lawyer_id)
    if (error) {
      showToast(error.message)
      return
    }
    await supabase
      .from('lawyers')
      .update({ office_role: memberRole === 'dono' ? 'owner' : 'member' })
      .eq('id', membro.lawyer_id)
    if (memberRole === 'dono') {
      await supabase.from('offices').update({ owner_id: membro.lawyer_id }).eq('id', officeId)
    }
    onChanged()
  }

  async function setOverride(key: PermissaoKey, state: OverrideState) {
    if (!isDono || !membro) return
    setSavingOverride(key)
    try {
      if (state === 'inherit') {
        const { error } = await supabase
          .from('member_permission_overrides')
          .delete()
          .eq('office_id', officeId)
          .eq('user_id', membro.lawyer_id)
          .eq('permissao', key)
        if (error) throw error
        setOverrides((prev) => {
          const next = { ...prev }
          delete next[key]
          return next
        })
      } else {
        const valor = state === 'allow'
        const { error } = await supabase.from('member_permission_overrides').upsert(
          {
            office_id: officeId,
            user_id: membro.lawyer_id,
            permissao: key,
            valor,
          },
          { onConflict: 'office_id,user_id,permissao' },
        )
        if (error) throw error
        setOverrides((prev) => ({ ...prev, [key]: valor }))
      }
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : 'Erro ao salvar permissão')
    } finally {
      setSavingOverride(null)
    }
  }

  async function remover() {
    if (!isDono || !membro || isSelf) return
    if (membro.role === 'dono') {
      showToast('Não é possível remover o dono.')
      return
    }
    if (!confirm(`Remover ${nome} do escritório?`)) return
    setRemoving(true)
    const { error } = await supabase
      .from('office_members')
      .delete()
      .eq('office_id', officeId)
      .eq('lawyer_id', membro.lawyer_id)
    if (!error) {
      await supabase
        .from('lawyers')
        .update({ office_id: null, office_role: null })
        .eq('id', membro.lawyer_id)
      onChanged()
      onClose()
    } else {
      showToast(error.message)
    }
    setRemoving(false)
  }

  return (
    <>
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Fechar"
        className="absolute inset-0"
        style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)' }}
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        className="relative h-full w-full max-w-md overflow-y-auto shadow-2xl"
        style={{
          background: isLight ? '#FFFFFF' : '#121212',
          borderLeft: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.08)',
        }}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4"
          style={{
            background: isLight ? '#FFFFFF' : '#121212',
            borderBottom: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)',
          }}
        >
          <div className="flex items-center gap-2">
            <User size={16} color="#D4AF37" />
            <span className="font-bold text-sm" style={{ color: title }}>
              Perfil do membro
            </span>
          </div>
          <div className="flex items-center gap-1">
            {podeApresentar && (
              <button
                type="button"
                onClick={() => setApresentar(true)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold"
                style={{ color: '#D4AF37', border: '1px solid rgba(212,175,55,0.35)' }}
                title="Apresentar perfil"
              >
                <Presentation size={14} />
                <span className="hidden sm:inline">Apresentar perfil</span>
              </button>
            )}
            <button type="button" onClick={onClose} style={{ color: muted }} aria-label="Fechar">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          <div className="flex items-start gap-4">
            <div
              className="w-16 h-16 rounded-2xl overflow-hidden flex items-center justify-center font-bold flex-shrink-0"
              style={{
                background: foto ? '#fff' : 'linear-gradient(135deg, #D4AF37, #B8941F)',
                color: '#000',
              }}
            >
              {foto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={foto} alt={nome} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                iniciaisNome(nome)
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-lg truncate" style={{ color: title }}>
                  {nome}
                </h3>
                <RoleTag nome={cargo?.nome || membro.role_nome} cor={cargo?.cor || membro.role_cor} />
              </div>
              {podeVerContato ? (
                <>
                  <p className="text-xs mt-1 flex items-center gap-1" style={{ color: muted }}>
                    <Mail size={12} /> {membro.email || '—'}
                  </p>
                  {membro.whatsapp && (
                    <p className="text-xs mt-0.5" style={{ color: muted }}>
                      WhatsApp: {membro.whatsapp}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-xs mt-1" style={{ color: muted }}>
                  Contato oculto (privacidade)
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div
              className="p-3 rounded-xl"
              style={{ background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.03)' }}
            >
              <div style={{ color: muted }}>Escritório</div>
              <div className="font-medium mt-0.5" style={{ color: title }}>
                {membro.office_nome || officeName || '—'}
              </div>
              {membro.team_name && (
                <div className="mt-1" style={{ color: muted }}>
                  {membro.team_name}
                </div>
              )}
            </div>
            <div
              className="p-3 rounded-xl"
              style={{ background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.03)' }}
            >
              <div style={{ color: muted }}>Entrada</div>
              <div className="font-medium mt-0.5" style={{ color: title }}>
                {membro.joined_at
                  ? new Date(membro.joined_at).toLocaleDateString('pt-BR')
                  : '—'}
              </div>
            </div>
          </div>

          <div>
            <div className="text-xs font-medium mb-2" style={{ color: muted }}>
              OABs
            </div>
            <div className="flex flex-wrap gap-2">
              {(membro.oabs && membro.oabs.length > 0
                ? membro.oabs
                : membro.oab_number
                  ? [{ numero: membro.oab_number, uf: membro.oab_uf, principal: true }]
                  : []
              ).map((o, i) => (
                <span
                  key={`${o.uf}-${o.numero}-${i}`}
                  className="text-[11px] px-2.5 py-1 rounded-full"
                  style={{
                    background: 'rgba(212,175,55,0.12)',
                    color: '#D4AF37',
                  }}
                >
                  OAB/{o.uf} {o.numero}
                  {o.principal ? ' ★' : ''}
                </span>
              ))}
              {!(membro.oabs?.length || membro.oab_number) && (
                <span className="text-xs" style={{ color: muted }}>
                  Nenhuma OAB cadastrada
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Tarefas abertas', value: stats.tarefasAbertas },
              { label: 'Concluídas', value: stats.tarefasConcluidas },
              { label: 'Petições no mês', value: stats.peticoesMes },
            ].map((s) => (
              <div
                key={s.label}
                className="p-3 rounded-xl text-center"
                style={{
                  background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.03)',
                  border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.05)',
                }}
              >
                <div className="text-lg font-bold" style={{ color: '#D4AF37' }}>
                  {s.value}
                </div>
                <div className="text-[10px] mt-0.5" style={{ color: muted }}>
                  {s.label}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-gold flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm"
              onClick={() => router.push(`/chat?para=${membro.lawyer_id}`)}
            >
              <MessageSquare size={15} /> Enviar mensagem
            </button>
            <button
              type="button"
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm"
              style={{
                border: '1px solid rgba(212,175,55,0.35)',
                color: '#D4AF37',
              }}
              onClick={() => router.push(`/prazos?atribuir=${membro.lawyer_id}`)}
            >
              Atribuir tarefa
            </button>
          </div>

          {isDono && (
            <>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: muted }}>
                  Nome de exibição
                </label>
                <div className="flex gap-2">
                  <input
                    className="flex-1 px-3 rounded-xl text-sm outline-none"
                    style={inputStyle}
                    value={displayDraft}
                    onChange={(e) => setDisplayDraft(e.target.value)}
                    placeholder="Como aparece na equipe"
                  />
                  <button
                    type="button"
                    disabled={savingName}
                    onClick={() => void salvarDisplayName()}
                    className="btn-gold px-3 rounded-xl"
                  >
                    {savingName ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  </button>
                </div>
                <p className="text-[10px] mt-1" style={{ color: muted }}>
                  Não use o nome do escritório. Prefira o nome pessoal do advogado.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: muted }}>
                  Cargo
                </label>
                <select
                  className="w-full px-3 rounded-xl text-sm outline-none"
                  style={inputStyle}
                  value={roleId}
                  onChange={(e) => void trocarCargo(e.target.value)}
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="text-xs font-medium mb-2" style={{ color: muted }}>
                  Permissões individuais
                </div>
                <p className="text-[10px] mb-3" style={{ color: muted }}>
                  Herdar do cargo (padrão) / Permitir / Bloquear — sobrescreve só para esta pessoa.
                </p>
                <div className="space-y-2">
                  {PERMISSAO_KEYS.map((key) => {
                    const state = toOverrideState(key, overrides)
                    const cargoVal = !!cargo?.permissoes?.[key]
                    return (
                      <div
                        key={key}
                        className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl"
                        style={{
                          background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.03)',
                        }}
                      >
                        <div className="flex-1 min-w-[140px] text-xs" style={{ color: title }}>
                          {PERMISSOES[key]}
                          <div className="text-[10px]" style={{ color: muted }}>
                            Cargo: {cargoVal ? 'sim' : 'não'}
                          </div>
                        </div>
                        <select
                          className="text-xs rounded-lg px-2 py-1.5 outline-none"
                          style={inputStyle}
                          disabled={savingOverride === key}
                          value={state}
                          onChange={(e) =>
                            void setOverride(key, e.target.value as OverrideState)
                          }
                        >
                          <option value="inherit">Herdar do cargo</option>
                          <option value="allow">Permitir</option>
                          <option value="deny">Bloquear</option>
                        </select>
                      </div>
                    )
                  })}
                </div>
              </div>

              {!isSelf && membro.role !== 'dono' && (
                <button
                  type="button"
                  disabled={removing}
                  onClick={() => void remover()}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm"
                  style={{
                    border: '1px solid rgba(239,68,68,0.4)',
                    color: '#ef4444',
                  }}
                >
                  {removing ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                  Remover do escritório
                </button>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
    {podeApresentar && (
      <MembroApresentacaoView
        open={apresentar}
        onClose={() => setApresentar(false)}
        lawyerId={membro.lawyer_id}
        isLight={isLight}
      />
    )}
    </>
  )
}
