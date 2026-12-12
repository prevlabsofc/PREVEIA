'use client'
import { showToast } from '@/lib/ui/toast'
import type { Database } from '@/lib/supabase/database.types'

import { useCallback, useEffect, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import {
  Building2,
  Loader2,
  Plus,
  Power,
  UserCog,
  Users,
  FileText,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import type { Office } from '@/lib/escritorio'
import { ensureDefaultRoles } from '@/lib/permissions/office-roles'
import { UFS_BRASIL } from '@/lib/estados-brasil'
import { nomeExibicao } from '@/lib/nome-exibicao'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type SubRow = {
  office: Office
  responsavelNome: string
  responsavelId: string | null
  membros: number
  clientes: number
  peticoesMes: number
}

type Props = {
  matrizId: string
  meId: string
  isLight: boolean
}

export function SubEscritoriosPanel({ matrizId, meId, isLight }: Props) {
  const [rows, setRows] = useState<SubRow[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    nome: '',
    cidade: '',
    uf: 'SP',
    emailResponsavel: '',
  })
  const [trocaId, setTrocaId] = useState<string | null>(null)
  const [novoEmail, setNovoEmail] = useState('')

  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const inputCls = 'w-full px-4 rounded-xl text-sm outline-none'
  const inputStyle = {
    height: 44,
    background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.04)',
    border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.08)',
    color: title,
  }

  const load = useCallback(async () => {
    setLoading(true)
    const { data: subs } = await supabase
      .from('offices')
      .select('*')
      .eq('parent_office_id', matrizId)
      .order('nome')

    const list = (subs as Office[]) || []
    const inicioMes = new Date()
    inicioMes.setDate(1)
    inicioMes.setHours(0, 0, 0, 0)
    const isoMes = inicioMes.toISOString()

    const enriched: SubRow[] = []
    for (const o of list) {
      const [{ data: mems }, { data: clients }, { data: docs }] = await Promise.all([
        supabase.from('office_members').select('lawyer_id, role').eq('office_id', o.id),
        supabase.from('clients').select('id', { count: 'exact', head: true }).eq('office_id', o.id),
        supabase
          .from('documents')
          .select('id', { count: 'exact', head: true })
          .eq('office_id', o.id)
          .gte('created_at', isoMes),
      ])

      const donos = (mems || []).filter((m) => m.role === 'dono' || m.role === 'gestor')
      let responsavelNome = '—'
      let responsavelId: string | null = null
      if (donos[0]) {
        responsavelId = donos[0].lawyer_id
        const { data: law } = await supabase
          .from('lawyers')
          .select('name, email, office_name')
          .eq('id', donos[0].lawyer_id)
          .maybeSingle()
        responsavelNome = nomeExibicao({
          name: law?.name,
          email: law?.email,
          office_name: o.nome,
        })
      }

      enriched.push({
        office: o,
        responsavelNome,
        responsavelId,
        membros: (mems || []).length,
        clientes: clients?.length ?? (clients as unknown as { count?: number })?.count ?? 0,
        peticoesMes: docs?.length ?? (docs as unknown as { count?: number })?.count ?? 0,
      })
    }

    // count com head:true devolve count no meta — refetch se zerado
    for (let i = 0; i < enriched.length; i++) {
      const o = enriched[i].office
      const [cRes, dRes] = await Promise.all([
        supabase
          .from('clients')
          .select('id', { count: 'exact', head: true })
          .eq('office_id', o.id),
        supabase
          .from('documents')
          .select('id', { count: 'exact', head: true })
          .eq('office_id', o.id)
          .gte('created_at', isoMes),
      ])
      enriched[i].clientes = cRes.count ?? 0
      enriched[i].peticoesMes = dRes.count ?? 0
    }

    setRows(enriched)
    setLoading(false)
  }, [matrizId])

  useEffect(() => {
    void load()
  }, [load])

  async function criarSub() {
    if (!form.nome.trim()) {
      showToast('Informe o nome do sub-escritório.')
      return
    }
    setSaving(true)
    const { data: office, error } = await supabase
      .from('offices')
      .insert({
        nome: form.nome.trim(),
        cidade: form.cidade.trim() || null,
        uf: form.uf || null,
        parent_office_id: matrizId,
        owner_id: meId,
        is_active: true,
        team_name: 'Equipe',
      })
      .select('*')
      .single()

    if (error || !office) {
      setSaving(false)
      showToast('Erro ao criar: ' + (error?.message || 'desconhecido'))
      return
    }

    try {
      await ensureDefaultRoles(supabase, office.id)
    } catch {
      /* roles opcional se migration não aplicada */
    }

    const email = form.emailResponsavel.trim().toLowerCase()
    if (email) {
      const { data: roleGestor } = await supabase
        .from('office_roles')
        .select('id')
        .eq('office_id', office.id)
        .ilike('nome', 'Gestor')
        .maybeSingle()

      const code = Math.random().toString(36).substring(2, 10).toUpperCase()
      await supabase.from('office_invites').insert({
        office_id: office.id,
        code,
        created_by: meId,
        email,
        role_id: roleGestor?.id || null,
        invite_type: 'email',
        status: 'pendente',
      })

      // Se já existe advogado com esse e-mail, vincula como gestor
      const { data: existing } = await supabase
        .from('lawyers')
        .select('id')
        .eq('email', email)
        .maybeSingle()
      if (existing?.id) {
        await supabase.from('office_members').upsert(
          {
            office_id: office.id,
            lawyer_id: existing.id,
            role: 'gestor',
            role_id: roleGestor?.id || null,
          },
          { onConflict: 'office_id,lawyer_id' },
        )
      }
    }

    setForm({ nome: '', cidade: '', uf: 'SP', emailResponsavel: '' })
    setShowForm(false)
    setSaving(false)
    await load()
  }

  async function desativar(id: string, ativo: boolean) {
    const { error } = await supabase
      .from('offices')
      .update({ is_active: !ativo })
      .eq('id', id)
    if (error) showToast(error.message)
    else await load()
  }

  async function trocarResponsavel(officeId: string) {
    const email = novoEmail.trim().toLowerCase()
    if (!email) return
    const { data: law } = await supabase
      .from('lawyers')
      .select('id')
      .eq('email', email)
      .maybeSingle()

    const { data: roleGestor } = await supabase
      .from('office_roles')
      .select('id')
      .eq('office_id', officeId)
      .ilike('nome', 'Gestor')
      .maybeSingle()

    if (law?.id) {
      await supabase.from('office_members').upsert(
        {
          office_id: officeId,
          lawyer_id: law.id,
          role: 'gestor',
          role_id: roleGestor?.id || null,
        },
        { onConflict: 'office_id,lawyer_id' },
      )
    } else {
      const code = Math.random().toString(36).substring(2, 10).toUpperCase()
      await supabase.from('office_invites').insert({
        office_id: officeId,
        code,
        created_by: meId,
        email,
        role_id: roleGestor?.id || null,
        invite_type: 'email',
        status: 'pendente',
      })
      showToast(`Convite gerado para ${email}. Código: ${code}`)
    }
    setTrocaId(null)
    setNovoEmail('')
    await load()
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="animate-spin" color="#D4AF37" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-sm" style={{ color: muted }}>
          Filiais da matriz com dados, equipe e permissões próprios.
        </p>
        <button
          type="button"
          className="btn-gold flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm"
          onClick={() => setShowForm((v) => !v)}
        >
          <Plus size={16} /> Novo sub-escritório
        </button>
      </div>

      {showForm && (
        <GlassCard intensity={0.35} style={{ padding: 24 }}>
          <h3 className="font-bold mb-4" style={{ color: title }}>
            Novo sub-escritório
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs mb-1" style={{ color: muted }}>
                Nome
              </label>
              <input
                className={inputCls}
                style={inputStyle}
                value={form.nome}
                onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: muted }}>
                Cidade
              </label>
              <input
                className={inputCls}
                style={inputStyle}
                value={form.cidade}
                onChange={(e) => setForm((f) => ({ ...f, cidade: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: muted }}>
                UF
              </label>
              <select
                className={inputCls}
                style={inputStyle}
                value={form.uf}
                onChange={(e) => setForm((f) => ({ ...f, uf: e.target.value }))}
              >
                {UFS_BRASIL.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs mb-1" style={{ color: muted }}>
                E-mail do responsável (Gestor)
              </label>
              <input
                type="email"
                className={inputCls}
                style={inputStyle}
                value={form.emailResponsavel}
                onChange={(e) => setForm((f) => ({ ...f, emailResponsavel: e.target.value }))}
                placeholder="gestor@escritorio.com.br"
              />
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            className="btn-gold mt-4 flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm"
            onClick={() => void criarSub()}
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
            Criar
          </button>
        </GlassCard>
      )}

      {rows.length === 0 ? (
        <GlassCard intensity={0.3} style={{ padding: 32 }}>
          <p className="text-sm text-center" style={{ color: muted }}>
            Nenhum sub-escritório ainda. Crie o primeiro com “+ Novo sub-escritório”.
          </p>
        </GlassCard>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => {
            const ativo = r.office.is_active !== false
            return (
              <GlassCard key={r.office.id} intensity={0.3} style={{ padding: 20 }}>
                <div className="flex flex-wrap items-start gap-4 justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <Building2 size={16} color="#D4AF37" />
                      <span className="font-bold" style={{ color: title }}>
                        {r.office.nome}
                      </span>
                      {!ativo && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: 'rgba(239,68,68,0.15)', color: '#EF4444' }}>
                          Inativo
                        </span>
                      )}
                    </div>
                    <p className="text-xs" style={{ color: muted }}>
                      {[r.office.cidade, r.office.uf].filter(Boolean).join('/') || 'Sem cidade'}
                      {' · '}Responsável: {r.responsavelNome}
                    </p>
                    <div className="flex flex-wrap gap-3 mt-2 text-xs" style={{ color: muted }}>
                      <span className="flex items-center gap-1">
                        <Users size={12} /> {r.membros} membros
                      </span>
                      <span className="flex items-center gap-1">
                        <Users size={12} /> {r.clientes} clientes
                      </span>
                      <span className="flex items-center gap-1">
                        <FileText size={12} /> {r.peticoesMes} petições no mês
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium"
                      style={{
                        background: isLight ? '#F5F5F5' : 'rgba(255,255,255,0.05)',
                        color: title,
                        border: isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.08)',
                      }}
                      onClick={() => {
                        setTrocaId(trocaId === r.office.id ? null : r.office.id)
                        setNovoEmail('')
                      }}
                    >
                      <UserCog size={14} /> Trocar responsável
                    </button>
                    <button
                      type="button"
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium"
                      style={{
                        background: ativo ? 'rgba(239,68,68,0.1)' : 'rgba(34,197,94,0.12)',
                        color: ativo ? '#EF4444' : '#22C55E',
                      }}
                      onClick={() => void desativar(r.office.id, ativo)}
                    >
                      <Power size={14} /> {ativo ? 'Desativar' : 'Reativar'}
                    </button>
                  </div>
                </div>
                {trocaId === r.office.id && (
                  <div className="mt-3 flex flex-wrap gap-2 items-end">
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-xs mb-1" style={{ color: muted }}>
                        E-mail do novo responsável
                      </label>
                      <input
                        type="email"
                        className={inputCls}
                        style={inputStyle}
                        value={novoEmail}
                        onChange={(e) => setNovoEmail(e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn-gold px-4 py-2.5 rounded-xl text-sm"
                      onClick={() => void trocarResponsavel(r.office.id)}
                    >
                      Confirmar
                    </button>
                  </div>
                )}
              </GlassCard>
            )
          })}
        </div>
      )}
    </div>
  )
}
