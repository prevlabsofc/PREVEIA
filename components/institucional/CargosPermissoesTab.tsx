'use client'
import { showToast } from '@/lib/ui/toast'

import { useState, type CSSProperties } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Check, Loader2, Plus, Trash2 } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { RoleColorLegend } from '@/components/avatar/RoleColorLegend'
import {
  PERMISSAO_KEYS,
  PERMISSOES,
  type OfficeRolePermissions,
  type OfficeRoleRow,
  type PermissaoKey,
} from '@/lib/permissions/can'
import { rotuloPapel } from '@/lib/papeis/rotulos'
import { COR_CARGO_DONO } from '@/lib/role-color'

type Props = {
  supabase: SupabaseClient
  officeId: string
  roles: OfficeRoleRow[]
  memberCounts: Record<string, number>
  isLight: boolean
  onReload: () => void
}

const CORES = ['#D4AF37', '#3B82F6', '#10B981', '#8B5CF6', '#F59E0B', '#EF4444', '#06B6D4', '#EC4899']

export function CargosPermissoesTab({
  supabase,
  officeId,
  roles,
  memberCounts,
  isLight,
  onReload,
}: Props) {
  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const inputStyle: CSSProperties = {
    height: 40,
    background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.04)',
    border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.08)',
    color: title,
  }

  const [busy, setBusy] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [newNome, setNewNome] = useState('')
  const [newCor, setNewCor] = useState('#6366F1')
  const [moveRoleId, setMoveRoleId] = useState<Record<string, string>>({})

  async function patchRole(
    roleId: string,
    patch: Partial<{ nome: string; cor: string; permissoes: OfficeRolePermissions }>,
  ) {
    setBusy(roleId)
    const { error } = await supabase.from('office_roles').update(patch).eq('id', roleId)
    setBusy(null)
    if (error) showToast(error.message)
    else onReload()
  }

  async function togglePerm(role: OfficeRoleRow, key: PermissaoKey) {
    if (role.is_system) return
    const next: OfficeRolePermissions = {
      ...role.permissoes,
      [key]: !role.permissoes[key],
    }
    await patchRole(role.id, { permissoes: next })
  }

  async function criarCargo() {
    const nome = newNome.trim()
    if (!nome) return
    setCreating(true)
    const { error } = await supabase.from('office_roles').insert({
      office_id: officeId,
      nome,
      cor: newCor,
      nivel: 40,
      permissoes: {
        edit_office: false,
        invite_members: false,
        create_assign_tasks: false,
        view_all_tasks: false,
        generate_petitions: false,
        generate_contracts: false,
        view_all_clients: false,
        move_clients: false,
        access_controladoria: false,
        access_financeiro: false,
      },
      is_system: false,
    })
    setCreating(false)
    if (error) {
      showToast(error.message)
      return
    }
    setNewNome('')
    onReload()
  }

  async function apagarCargo(role: OfficeRoleRow) {
    if (role.is_system) {
      showToast('O cargo do sócio fundador não pode ser apagado.')
      return
    }
    const count = memberCounts[role.id] || 0
    if (count > 0) {
      const destino = moveRoleId[role.id]
      if (!destino) {
        showToast('Escolha um cargo de destino para mover os membros antes de apagar.')
        return
      }
      if (!confirm(`Mover ${count} membro(s) e apagar "${rotuloPapel(role.nome)}"?`)) return
      const dest = roles.find((r) => r.id === destino)
      const { error: moveErr } = await supabase
        .from('office_members')
        .update({
          role_id: destino,
          role: dest?.is_system ? 'dono' : 'advogado',
        })
        .eq('office_id', officeId)
        .eq('role_id', role.id)
      if (moveErr) {
        showToast(moveErr.message)
        return
      }
    } else if (!confirm(`Apagar o cargo "${rotuloPapel(role.nome)}"?`)) {
      return
    }

    setBusy(role.id)
    const { error } = await supabase.from('office_roles').delete().eq('id', role.id)
    setBusy(null)
    if (error) showToast(error.message)
    else onReload()
  }

  return (
    <div className="space-y-6">
      <GlassCard intensity={0.3} style={{ padding: 24 }}>
        <h2 className="font-bold mb-1" style={{ color: title }}>
          Cargos
        </h2>
        <p className="text-xs mb-4" style={{ color: muted }}>
          Nome e cor editáveis. O cargo do sócio fundador pode ser renomeado, mas não perde permissões nem pode ser apagado.
          A bolinha no avatar usa estas cores (sócio fundador permanece dourado {COR_CARGO_DONO}).
        </p>
        <RoleColorLegend
          className="mb-4"
          isLight={isLight}
          roles={roles.map((r) => ({ id: r.id, nome: r.nome, cor: r.cor }))}
        />
        <div className="space-y-3">
          {roles.map((role) => (
            <div
              key={role.id}
              className="p-4 rounded-2xl"
              style={{
                background: isLight ? '#FFFFFF' : 'rgba(255,255,255,0.02)',
                border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)',
              }}
            >
              <div className="flex flex-wrap items-center gap-3 mb-3">
                <input
                  type="color"
                  value={role.cor}
                  onChange={(e) => void patchRole(role.id, { cor: e.target.value })}
                  className="w-9 h-9 rounded-lg cursor-pointer border-0 bg-transparent"
                  title="Cor do cargo"
                />
                <input
                  className="flex-1 min-w-[160px] px-3 rounded-xl text-sm outline-none"
                  style={inputStyle}
                  defaultValue={rotuloPapel(role.nome) || role.nome}
                  key={`${role.id}-${role.nome}`}
                  onBlur={(e) => {
                    const nome = e.target.value.trim()
                    if (!nome) return
                    if (nome === role.nome) return
                    // Rótulo mapeado do nome legado — não regrava o banco.
                    if (rotuloPapel(role.nome) === nome) return
                    void patchRole(role.id, { nome })
                  }}
                />
                <span className="text-[11px]" style={{ color: muted }}>
                  {memberCounts[role.id] || 0} membro(s)
                  {role.is_system ? ' · sistema' : ''}
                </span>
                {!role.is_system && (
                  <div className="flex items-center gap-2">
                    {(memberCounts[role.id] || 0) > 0 && (
                      <select
                        className="text-xs rounded-lg px-2 py-1.5 outline-none"
                        style={inputStyle}
                        value={moveRoleId[role.id] || ''}
                        onChange={(e) =>
                          setMoveRoleId((m) => ({ ...m, [role.id]: e.target.value }))
                        }
                      >
                        <option value="">Mover para…</option>
                        {roles
                          .filter((r) => r.id !== role.id)
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              {rotuloPapel(r.nome)}
                            </option>
                          ))}
                      </select>
                    )}
                    <button
                      type="button"
                      disabled={busy === role.id}
                      onClick={() => void apagarCargo(role)}
                      style={{ color: '#ef4444' }}
                      title="Apagar cargo"
                    >
                      {busy === role.id ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <Trash2 size={15} />
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 mt-4">
          <input
            className="flex-1 min-w-[180px] px-3 rounded-xl text-sm outline-none"
            style={inputStyle}
            placeholder="Novo cargo"
            value={newNome}
            onChange={(e) => setNewNome(e.target.value)}
          />
          <div className="flex items-center gap-1">
            {CORES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setNewCor(c)}
                className="w-6 h-6 rounded-full"
                style={{
                  background: c,
                  outline: newCor === c ? '2px solid #fff' : 'none',
                  boxShadow: newCor === c ? `0 0 0 2px ${c}` : undefined,
                }}
              />
            ))}
          </div>
          <button
            type="button"
            disabled={creating || !newNome.trim()}
            onClick={() => void criarCargo()}
            className="btn-gold flex items-center gap-2 px-4 py-2 rounded-xl text-sm"
          >
            {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
            Criar
          </button>
        </div>
      </GlassCard>

      <GlassCard intensity={0.3} style={{ padding: 24 }}>
        <h2 className="font-bold mb-1" style={{ color: title }}>
          Matriz de permissões
        </h2>
        <p className="text-xs mb-4" style={{ color: muted }}>
          Só o sócio fundador edita. O cargo de sistema mantém todas as permissões.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[720px]">
            <thead>
              <tr>
                <th className="text-left py-2 pr-3 font-medium" style={{ color: muted }}>
                  Permissão
                </th>
                {roles.map((r) => (
                  <th key={r.id} className="text-center py-2 px-2 font-medium" style={{ color: r.cor }}>
                    {rotuloPapel(r.nome)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PERMISSAO_KEYS.map((key) => (
                <tr
                  key={key}
                  style={{
                    borderTop: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.05)',
                  }}
                >
                  <td className="py-2.5 pr-3" style={{ color: title }}>
                    {PERMISSOES[key]}
                  </td>
                  {roles.map((r) => {
                    const checked = !!r.permissoes[key]
                    const locked = r.is_system
                    return (
                      <td key={r.id} className="text-center py-2.5">
                        <button
                          type="button"
                          disabled={locked || busy === r.id}
                          onClick={() => void togglePerm(r, key)}
                          className="w-7 h-7 rounded-md inline-flex items-center justify-center mx-auto"
                          style={{
                            background: checked ? `${r.cor}33` : isLight ? '#F0F0F0' : 'rgba(255,255,255,0.04)',
                            border: `1px solid ${checked ? r.cor : isLight ? '#DDD' : 'rgba(255,255,255,0.1)'}`,
                            opacity: locked ? 0.7 : 1,
                            cursor: locked ? 'not-allowed' : 'pointer',
                          }}
                          title={locked ? 'Cargo do sócio fundador: sempre permitido' : undefined}
                        >
                          {checked && <Check size={14} color={r.cor} />}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  )
}
