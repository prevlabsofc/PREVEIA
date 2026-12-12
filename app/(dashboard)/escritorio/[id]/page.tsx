'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { Building2, Loader2, Upload } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import {
  EquipeTab,
  type EquipeMember,
  type InviteRow,
} from '@/components/institucional/EquipeTab'
import { FilialModal, type MembroOpcao } from '@/components/escritorio/FilialModal'
import { useOfficeScopeOptional } from '@/components/office/OfficeProvider'
import {
  logoEscritorioUsuario,
  mascaraCNPJ,
  type Office,
} from '@/lib/escritorio'
import { mascaraCEP } from '@/lib/formatar-endereco'
import { buscarEnderecoViaCep } from '@/lib/viacep'
import { nomeExibicao } from '@/lib/nome-exibicao'
import { type CanContext, type OfficeRoleRow } from '@/lib/permissions/can'
import {
  carregarPermissoesUsuario,
  ensureDefaultRoles,
  listarCargosEscritorio,
} from '@/lib/permissions/office-roles'
import { showToast } from '@/lib/ui/toast'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type TabId = 'dados' | 'equipe' | 'clientes' | 'desempenho' | 'config'

type ClienteRow = {
  id: string
  name: string
  cpf: string | null
  status: string | null
}

type SerieMes = { mes: string; peticoes: number; tarefas: number; clientes: number }

type RankingMembro = { lawyer_id: string; name: string; peticoes: number; tarefas: number }

export default function EscritorioUnidadePage() {
  const params = useParams()
  const router = useRouter()
  const officeId = String(params?.id || '')
  const officeScope = useOfficeScopeOptional()

  const [isLight, setIsLight] = useState(false)
  const [tab, setTab] = useState<TabId>('dados')
  const [loading, setLoading] = useState(true)
  const [office, setOffice] = useState<Office | null>(null)
  const [matriz, setMatriz] = useState<Office | null>(null)
  const [podeEditar, setPodeEditar] = useState(false)
  const [podeGerenciarGrupo, setPodeGerenciarGrupo] = useState(false)
  const [meId, setMeId] = useState<string | null>(null)
  const [isDono, setIsDono] = useState(false)
  const [canCtx, setCanCtx] = useState<CanContext>({ isDono: false, permissions: {} })
  const [members, setMembers] = useState<EquipeMember[]>([])
  const [roles, setRoles] = useState<OfficeRoleRow[]>([])
  const [invites, setInvites] = useState<InviteRow[]>([])
  const [teamName, setTeamName] = useState('Equipe')
  const [clientes, setClientes] = useState<ClienteRow[]>([])
  const [unidadesGrupo, setUnidadesGrupo] = useState<Office[]>([])
  const [serie, setSerie] = useState<SerieMes[]>([])
  const [ranking, setRanking] = useState<RankingMembro[]>([])
  const [saving, setSaving] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [membrosOpcao, setMembrosOpcao] = useState<MembroOpcao[]>([])
  const [form, setForm] = useState({
    nome: '',
    cnpj: '',
    oab_sociedade: '',
    logo_url: '',
    descricao_curta: '',
    cep: '',
    logradouro: '',
    numero: '',
    complemento: '',
    bairro: '',
    cidade: '',
    uf: '',
    telefone: '',
    email_intimacao: '',
    email_comercial: '',
    team_name: '',
    herda_modelos_matriz: true,
    herda_checklists_matriz: true,
  })
  const [logoUploading, setLogoUploading] = useState(false)
  const logoInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const obs = new MutationObserver(check)
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])

  const muted = isLight ? '#6B7280' : '#999'
  const title = isLight ? '#1E1E1E' : '#fff'
  const cardBg = isLight ? '#FFFFFF' : 'rgba(255,255,255,0.03)'
  const border = isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.08)'
  const inputBg = isLight ? '#FFFFFF' : 'rgba(255,255,255,0.04)'
  const inputBorder = isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.1)'

  const load = useCallback(async () => {
    if (!officeId) return
    setLoading(true)
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return
      setMeId(user.id)

      const { data: of } = await supabase
        .from('offices')
        .select('*')
        .eq('id', officeId)
        .maybeSingle()
      if (!of) {
        setOffice(null)
        return
      }
      const o = of as Office
      setOffice(o)
      setTeamName(o.team_name || 'Equipe')
      setForm({
        nome: o.nome || '',
        cnpj: o.cnpj ? mascaraCNPJ(o.cnpj) : '',
        oab_sociedade: o.oab_sociedade || '',
        logo_url: logoEscritorioUsuario(o.logo_url) || '',
        descricao_curta: String(o.descricao_curta || '').slice(0, 60),
        cep: o.cep ? mascaraCEP(o.cep) : '',
        logradouro: o.logradouro || '',
        numero: o.numero || '',
        complemento: o.complemento || '',
        bairro: o.bairro || '',
        cidade: o.cidade || '',
        uf: o.uf || '',
        telefone: o.telefone || '',
        email_intimacao: o.email_intimacao || '',
        email_comercial: o.email_comercial || '',
        team_name: o.team_name || 'Equipe',
        herda_modelos_matriz: o.herda_modelos_matriz !== false,
        herda_checklists_matriz: o.herda_checklists_matriz !== false,
      })

      const matrizId = o.parent_office_id || o.id
      const { data: mz } = o.parent_office_id
        ? await supabase.from('offices').select('*').eq('id', matrizId).maybeSingle()
        : { data: o }
      setMatriz((mz as Office) || o)

      const { data: filiais } = await supabase
        .from('offices')
        .select('*')
        .eq('parent_office_id', matrizId)
      setUnidadesGrupo([((mz as Office) || o), ...((filiais as Office[]) || [])])

      await ensureDefaultRoles(supabase, officeId)
      const perms = await carregarPermissoesUsuario(supabase, user.id, officeId)
      setIsDono(perms.isDono || o.owner_id === user.id)
      setCanCtx(perms.context)
      setPodeEditar(
        !!(
          perms.isDono ||
          o.owner_id === user.id ||
          perms.permissions?.edit_office ||
          perms.context?.isDono
        ),
      )

      const donoGrupo = (mz as Office)?.owner_id === user.id
      setPodeGerenciarGrupo(donoGrupo)
      if (donoGrupo) setPodeEditar(true)

      const [{ data: memRows }, rolesList, { data: inviteRows }, { data: cliRows }] =
        await Promise.all([
          supabase
            .from('office_members')
            .select('lawyer_id, role, role_id, display_name, created_at')
            .eq('office_id', officeId),
          listarCargosEscritorio(supabase, officeId),
          supabase
            .from('office_invites')
            .select(
              'id, code, email, role_id, invite_type, status, expires_at, created_at, used',
            )
            .eq('office_id', officeId)
            .order('created_at', { ascending: false }),
          supabase
            .from('clients')
            .select('id, name, cpf, status')
            .eq('office_id', officeId)
            .order('name')
            .limit(200),
        ])

      setRoles(rolesList)
      setInvites((inviteRows || []) as InviteRow[])
      setClientes((cliRows || []) as ClienteRow[])

      const rolesById = new Map(rolesList.map((r) => [r.id, r]))
      const lawyerIds = (memRows || []).map((m) => m.lawyer_id)
      const memberList: EquipeMember[] = []
      if (lawyerIds.length > 0) {
        const { data: lawyers } = await supabase
          .from('lawyers')
          .select('id, name, email, oab_number, oab_uf, selfie_url')
          .in('id', lawyerIds)
        const byId = new Map((lawyers || []).map((l) => [l.id, l]))
        for (const m of memRows || []) {
          const l = byId.get(m.lawyer_id)
          const role = m.role_id ? rolesById.get(m.role_id) : undefined
          const isDonoMem = m.lawyer_id === o.owner_id
          memberList.push({
            lawyer_id: m.lawyer_id,
            role: isDonoMem ? 'dono' : 'advogado',
            role_id: m.role_id || null,
            role_nome: isDonoMem
              ? 'CEO / Dono'
              : m.role === 'gestor'
                ? 'Gestor'
                : role?.nome &&
                    role.nome.toLowerCase() !== 'ceo / dono' &&
                    role.nome.toLowerCase() !== 'dono'
                  ? role.nome
                  : 'Advogado',
            role_cor: isDonoMem ? '#D9A21B' : role?.cor || null,
            selfie_url: (l as { selfie_url?: string | null } | undefined)?.selfie_url || null,
            name: nomeExibicao({
              display_name: m.display_name,
              name: l?.name,
              email: l?.email,
            }),
            email: l?.email || '',
            oab_number: l?.oab_number || '',
            oab_uf: l?.oab_uf || '',
          })
        }
      }
      setMembers(memberList)

      // Membros da matriz para modal
      const { data: memsMat } = await supabase
        .from('office_members')
        .select('lawyer_id, lawyers(name, email)')
        .eq('office_id', matrizId)
      setMembrosOpcao(
        (memsMat || []).map((m: any) => ({
          lawyer_id: m.lawyer_id,
          name: m.lawyers?.name || m.lawyers?.email || 'Membro',
          email: m.lawyers?.email,
        })),
      )

      // Desempenho: últimos 6 meses
      const now = new Date()
      const meses: SerieMes[] = []
      for (let i = 5; i >= 0; i--) {
        const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
        const y = d.getUTCFullYear()
        const m = String(d.getUTCMonth() + 1).padStart(2, '0')
        const start = `${y}-${m}-01T00:00:00.000Z`
        const endD = new Date(Date.UTC(y, d.getUTCMonth() + 1, 1))
        const end = endD.toISOString()
        const [{ count: pet }, { count: tar }, { count: cli }] = await Promise.all([
          supabase
            .from('documents')
            .select('id', { count: 'exact', head: true })
            .eq('office_id', officeId)
            .gte('created_at', start)
            .lt('created_at', end),
          supabase
            .from('tasks')
            .select('id', { count: 'exact', head: true })
            .eq('office_id', officeId)
            .gte('created_at', start)
            .lt('created_at', end),
          supabase
            .from('clients')
            .select('id', { count: 'exact', head: true })
            .eq('office_id', officeId)
            .gte('created_at', start)
            .lt('created_at', end),
        ])
        meses.push({
          mes: `${m}/${String(y).slice(2)}`,
          peticoes: pet ?? 0,
          tarefas: tar ?? 0,
          clientes: cli ?? 0,
        })
      }
      setSerie(meses)

      // Ranking simples (mês atual)
      const mesAtual = meses[meses.length - 1]
      if (mesAtual && lawyerIds.length > 0) {
        const startMes = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01T00:00:00.000Z`
        const { data: docs } = await supabase
          .from('documents')
          .select('lawyer_id')
          .eq('office_id', officeId)
          .gte('created_at', startMes)
        const { data: tks } = await supabase
          .from('tasks')
          .select('criado_por')
          .eq('office_id', officeId)
          .gte('created_at', startMes)

        const map = new Map<string, RankingMembro>()
        for (const mem of memberList) {
          map.set(mem.lawyer_id, {
            lawyer_id: mem.lawyer_id,
            name: mem.name,
            peticoes: 0,
            tarefas: 0,
          })
        }
        for (const d of docs || []) {
          const id = d.lawyer_id as string
          if (!map.has(id)) continue
          map.get(id)!.peticoes += 1
        }
        for (const t of tks || []) {
          const id = t.criado_por as string
          if (!map.has(id)) continue
          map.get(id)!.tarefas += 1
        }
        setRanking(
          Array.from(map.values()).sort(
            (a, b) => b.peticoes + b.tarefas - (a.peticoes + a.tarefas),
          ),
        )
      } else {
        setRanking([])
      }
    } finally {
      setLoading(false)
    }
  }, [officeId])

  useEffect(() => {
    void load()
  }, [load])

  const tabs: { id: TabId; label: string }[] = [
    { id: 'dados', label: 'Dados' },
    { id: 'equipe', label: 'Equipe' },
    { id: 'clientes', label: 'Clientes' },
    { id: 'desempenho', label: 'Desempenho' },
    { id: 'config', label: 'Configurações' },
  ]

  async function salvarDados() {
    if (!office || !podeEditar) return
    setSaving(true)
    try {
      const res = await fetch(`/api/escritorio/filiais/${office.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: form.nome,
          cnpj: form.cnpj,
          oab_sociedade: form.oab_sociedade,
          logo_url: form.logo_url || null,
          descricao_curta: form.descricao_curta.trim().slice(0, 60) || null,
          cep: form.cep,
          logradouro: form.logradouro,
          numero: form.numero,
          complemento: form.complemento,
          bairro: form.bairro,
          cidade: form.cidade,
          uf: form.uf,
          telefone: form.telefone,
          email_intimacao: form.email_intimacao,
          email_comercial: form.email_comercial,
          team_name: form.team_name,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        showToast(json.error || 'Falha ao salvar', 'erro')
        return
      }
      showToast('Dados salvos', 'ok')
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('marple:escritorio-refresh'))
      }
      void officeScope?.refreshOffices()
      void load()
    } finally {
      setSaving(false)
    }
  }

  async function salvarConfig() {
    if (!office || !podeEditar) return
    setSaving(true)
    try {
      const res = await fetch(`/api/escritorio/filiais/${office.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          herda_modelos_matriz: form.herda_modelos_matriz,
          herda_checklists_matriz: form.herda_checklists_matriz,
          team_name: form.team_name,
        }),
      })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        showToast(json.error || 'Falha ao salvar', 'erro')
        return
      }
      showToast('Configurações salvas', 'ok')
      void load()
    } finally {
      setSaving(false)
    }
  }

  async function toggleAtivo() {
    if (!office?.parent_office_id || !podeGerenciarGrupo) return
    const desativar = office.is_active !== false
    if (desativar && !window.confirm('Desativar esta filial? Os dados permanecem.')) {
      return
    }
    const res = await fetch(`/api/escritorio/filiais/${office.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acao: desativar ? 'desativar' : 'reativar' }),
    })
    if (!res.ok) {
      showToast('Não foi possível alterar o status', 'erro')
      return
    }
    showToast(desativar ? 'Filial desativada' : 'Filial reativada', 'ok')
    void load()
  }

  async function excluirFilial() {
    if (!office?.parent_office_id || !podeGerenciarGrupo) return
    if (!window.confirm('Excluir esta filial permanentemente? Só é possível sem clientes/docs.')) {
      return
    }
    const res = await fetch(`/api/escritorio/filiais/${office.id}`, { method: 'DELETE' })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      showToast(json.message || json.error || 'Não foi possível excluir', 'erro')
      return
    }
    showToast('Filial excluída', 'ok')
    router.push('/escritorio')
  }

  async function moverCliente(clientId: string, destino: string) {
    const res = await fetch(`/api/clientes/${clientId}/mover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ destino_office_id: destino }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      showToast(json.error || 'Falha ao mover', 'erro')
      return
    }
    showToast('Cliente movido', 'ok')
    void load()
  }

  async function moverMembro(lawyerId: string, destino: string) {
    if (!office) return
    const res = await fetch('/api/escritorio/mover-membro', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lawyer_id: lawyerId,
        from_office_id: office.id,
        to_office_id: destino,
      }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      showToast(json.error || 'Falha ao mover membro', 'erro')
      return
    }
    showToast('Membro movido', 'ok')
    void load()
  }

  async function tornarAtivo() {
    if (!office) return
    const res = await fetch('/api/escritorio/ativar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ office_id: office.id }),
    })
    if (!res.ok) {
      showToast('Não foi possível ativar', 'erro')
      return
    }
    officeScope?.setSelectedOfficeId(office.id)
    await officeScope?.refreshOffices()
    showToast('Unidade ativa para você', 'ok')
  }

  const maxSerie = useMemo(() => {
    let m = 1
    for (const s of serie) {
      m = Math.max(m, s.peticoes, s.tarefas, s.clientes)
    }
    return m
  }, [serie])

  const logo = logoEscritorioUsuario(office?.logo_url || matriz?.logo_url)
  const isFilial = !!office?.parent_office_id

  if (loading) {
    return (
      <PageContainer title="Unidade" backFallback="/escritorio">
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin" style={{ color: '#D4AF37' }} />
        </div>
      </PageContainer>
    )
  }

  if (!office || !meId) {
    return (
      <PageContainer title="Unidade" backFallback="/escritorio">
        <p style={{ color: muted }}>Unidade não encontrada ou sem acesso.</p>
      </PageContainer>
    )
  }

  const inputCls = 'w-full rounded-xl px-3 py-2.5 text-sm outline-none'
  const inputStyle = { background: inputBg, border: inputBorder, color: title }

  return (
    <PageContainer
      title={office.nome || 'Unidade'}
      subtitle={isFilial ? 'Filial' : 'Matriz'}
      backFallback="/escritorio"
      primaryAction={
        <button
          type="button"
          onClick={() => void tornarAtivo()}
          className="px-3 py-2 rounded-xl text-xs font-semibold"
          style={{
            background: 'rgba(212,175,55,0.15)',
            color: '#D4AF37',
            border: '1px solid rgba(212,175,55,0.3)',
          }}
        >
          Tornar ativo
        </button>
      }
    >
      <div className="flex items-center gap-3 mb-4">
        <div
          className="w-12 h-12 rounded-xl overflow-hidden flex items-center justify-center flex-shrink-0"
          style={{ background: logo ? '#fff' : 'rgba(212,175,55,0.12)', border }}
        >
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className="w-full h-full object-contain" />
          ) : (
            <span className="text-sm font-bold" style={{ color: '#D4AF37' }}>
              {(office.nome || 'E').slice(0, 2).toUpperCase()}
            </span>
          )}
        </div>
        <div className="min-w-0">
          <div className="font-semibold truncate" style={{ color: title }}>
            {office.nome}
          </div>
          <div className="text-xs" style={{ color: muted }}>
            {[office.cidade, office.uf].filter(Boolean).join('/') || '—'}
            {office.is_active === false ? ' · Inativa' : ''}
          </div>
        </div>
      </div>

      {/* Abas roláveis */}
      <div
        className="flex gap-1 overflow-x-auto pb-2 mb-4 -mx-1 px-1"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {tabs.map((t) => {
          const active = tab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className="px-3 py-2 rounded-full text-xs font-medium whitespace-nowrap flex-shrink-0"
              style={{
                background: active
                  ? isLight
                    ? '#FFF8E7'
                    : 'rgba(212,175,55,0.15)'
                  : 'transparent',
                color: active ? '#D4AF37' : muted,
                border: active
                  ? '1px solid rgba(212,175,55,0.35)'
                  : '1px solid transparent',
              }}
            >
              {t.label}
            </button>
          )
        })}
      </div>

      {tab === 'dados' && (
        <div className="rounded-2xl p-4 space-y-3" style={{ background: cardBg, border }}>
          <div className="flex items-center gap-4 mb-2">
            <div
              className="w-14 h-14 rounded-xl flex items-center justify-center overflow-hidden flex-shrink-0"
              style={{ background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.04)', border }}
            >
              {form.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.logo_url} alt="" className="w-full h-full object-contain" />
              ) : (
                <Building2 size={22} color="#D4AF37" />
              )}
            </div>
            {podeEditar && (
              <div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (!file || !office) return
                    setLogoUploading(true)
                    try {
                      const ext = file.name.split('.').pop() || 'png'
                      const path = `offices/${office.id}/${Date.now()}.${ext}`
                      const { error } = await supabase.storage
                        .from('logos')
                        .upload(path, file, { upsert: true })
                      if (error) {
                        showToast(error.message || 'Falha no upload', 'erro')
                        return
                      }
                      const { data: pub } = supabase.storage.from('logos').getPublicUrl(path)
                      setForm((f) => ({ ...f, logo_url: pub.publicUrl }))
                    } finally {
                      setLogoUploading(false)
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  disabled={logoUploading}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold"
                  style={{ border, color: '#D4AF37' }}
                >
                  {logoUploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                  Enviar logo
                </button>
              </div>
            )}
          </div>
          <label className="block space-y-1">
            <span className="text-xs" style={{ color: muted }}>
              Descrição curta do escritório
            </span>
            <input
              className={inputCls}
              style={inputStyle}
              disabled={!podeEditar}
              maxLength={60}
              value={form.descricao_curta}
              placeholder="Ex.: Previdenciário · Lago da Pedra/MA"
              onChange={(e) =>
                setForm((f) => ({ ...f, descricao_curta: e.target.value.slice(0, 60) }))
              }
            />
            <span className="text-[10px]" style={{ color: muted }}>
              Opcional · até 60 caracteres · {form.descricao_curta.length}/60
            </span>
          </label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(
              [
                ['nome', 'Nome'],
                ['cnpj', 'CNPJ'],
                ['oab_sociedade', 'OAB sociedade'],
                ['telefone', 'Telefone'],
                ['email_intimacao', 'E-mail intimação'],
                ['email_comercial', 'E-mail comercial'],
                ['cep', 'CEP'],
                ['logradouro', 'Logradouro'],
                ['numero', 'Número'],
                ['complemento', 'Complemento'],
                ['bairro', 'Bairro'],
                ['cidade', 'Cidade'],
                ['uf', 'UF'],
                ['team_name', 'Nome da equipe'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="block space-y-1">
                <span className="text-xs" style={{ color: muted }}>
                  {label}
                </span>
                <input
                  className={inputCls}
                  style={inputStyle}
                  disabled={!podeEditar}
                  value={form[key]}
                  onChange={(e) => {
                    let v = e.target.value
                    if (key === 'cnpj') v = mascaraCNPJ(v)
                    if (key === 'cep') v = mascaraCEP(v)
                    if (key === 'uf') v = v.toUpperCase().slice(0, 2)
                    setForm((f) => ({ ...f, [key]: v }))
                  }}
                  onBlur={
                    key === 'cep'
                      ? async () => {
                          const end = await buscarEnderecoViaCep(form.cep)
                          if (!end) return
                          setForm((f) => ({
                            ...f,
                            cep: end.cep,
                            logradouro: end.logradouro || f.logradouro,
                            bairro: end.bairro || f.bairro,
                            cidade: end.cidade || f.cidade,
                            uf: end.uf || f.uf,
                          }))
                        }
                      : undefined
                  }
                />
              </label>
            ))}
          </div>
          {podeEditar && (
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => void salvarDados()}
                disabled={saving}
                className="px-4 py-2 rounded-xl text-sm font-semibold"
                style={{ background: '#D4AF37', color: '#1A1508' }}
              >
                {saving ? 'Salvando…' : 'Salvar'}
              </button>
              {isFilial && podeGerenciarGrupo && (
                <>
                  <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="px-4 py-2 rounded-xl text-sm"
                    style={{ border, color: title }}
                  >
                    Editar no modal
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleAtivo()}
                    className="px-4 py-2 rounded-xl text-sm"
                    style={{ color: office.is_active === false ? '#16A34A' : '#EF4444' }}
                  >
                    {office.is_active === false ? 'Reativar' : 'Desativar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void excluirFilial()}
                    className="px-4 py-2 rounded-xl text-sm"
                    style={{ color: '#EF4444' }}
                  >
                    Excluir
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'equipe' && (
        <div className="space-y-4">
          <EquipeTab
            supabase={supabase}
            officeId={officeId}
            meId={meId}
            members={members}
            roles={roles}
            invites={invites}
            teamName={teamName}
            isDono={isDono || podeGerenciarGrupo}
            canCtx={canCtx}
            isLight={isLight}
            onReload={() => void load()}
            onTeamNameSaved={(n) => setTeamName(n)}
            onMemberRoleChanged={() => void load()}
            onOpenMember={() => {}}
          />
          {(podeEditar || podeGerenciarGrupo) && unidadesGrupo.length > 1 && (
            <div className="rounded-2xl p-4" style={{ background: cardBg, border }}>
              <div className="text-sm font-semibold mb-2" style={{ color: title }}>
                Mover membro para outra unidade
              </div>
              <div className="space-y-2">
                {members
                  .filter((m) => m.role !== 'dono')
                  .map((m) => (
                    <div
                      key={m.lawyer_id}
                      className="flex flex-col sm:flex-row sm:items-center gap-2 text-sm"
                    >
                      <span className="flex-1 truncate" style={{ color: title }}>
                        {m.name}
                      </span>
                      <select
                        className="rounded-xl px-2 py-1.5 text-xs"
                        style={inputStyle}
                        defaultValue=""
                        onChange={(e) => {
                          const dest = e.target.value
                          if (!dest) return
                          void moverMembro(m.lawyer_id, dest)
                          e.target.value = ''
                        }}
                      >
                        <option value="">Mover para…</option>
                        {unidadesGrupo
                          .filter((u) => u.id !== officeId)
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.nome}
                            </option>
                          ))}
                      </select>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'clientes' && (
        <div className="rounded-2xl overflow-hidden" style={{ background: cardBg, border }}>
          {clientes.length === 0 ? (
            <p className="p-4 text-sm" style={{ color: muted }}>
              Nenhum cliente nesta unidade.
            </p>
          ) : (
            <ul className="divide-y" style={{ borderColor: isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)' }}>
              {clientes.map((c) => (
                <li
                  key={c.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2"
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate" style={{ color: title }}>
                      {c.name}
                    </div>
                    <div className="text-[11px]" style={{ color: muted }}>
                      {c.cpf || '—'}
                      {c.status === 'archived' ? ' · Arquivado' : ''}
                    </div>
                  </div>
                  {(podeEditar || podeGerenciarGrupo) && unidadesGrupo.length > 1 && (
                    <select
                      className="rounded-xl px-2 py-1.5 text-xs"
                      style={inputStyle}
                      defaultValue=""
                      onChange={(e) => {
                        const dest = e.target.value
                        if (!dest) return
                        void moverCliente(c.id, dest)
                        e.target.value = ''
                      }}
                    >
                      <option value="">Mover para…</option>
                      {unidadesGrupo
                        .filter((u) => u.id !== officeId)
                        .map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.nome}
                          </option>
                        ))}
                    </select>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'desempenho' && (
        <div className="space-y-4">
          <div className="rounded-2xl p-4" style={{ background: cardBg, border }}>
            <div className="text-sm font-semibold mb-3" style={{ color: title }}>
              Últimos 6 meses
            </div>
            <div className="flex items-end gap-2 h-40">
              {serie.map((s) => (
                <div key={s.mes} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  <div className="w-full flex items-end gap-0.5 h-28">
                    <div
                      className="flex-1 rounded-t"
                      style={{
                        height: `${(s.peticoes / maxSerie) * 100}%`,
                        background: '#D4AF37',
                        minHeight: s.peticoes ? 4 : 0,
                      }}
                      title={`Petições: ${s.peticoes}`}
                    />
                    <div
                      className="flex-1 rounded-t"
                      style={{
                        height: `${(s.tarefas / maxSerie) * 100}%`,
                        background: isLight ? '#94A3B8' : '#64748B',
                        minHeight: s.tarefas ? 4 : 0,
                      }}
                      title={`Tarefas: ${s.tarefas}`}
                    />
                    <div
                      className="flex-1 rounded-t"
                      style={{
                        height: `${(s.clientes / maxSerie) * 100}%`,
                        background: isLight ? '#CBD5E1' : '#475569',
                        minHeight: s.clientes ? 4 : 0,
                      }}
                      title={`Clientes: ${s.clientes}`}
                    />
                  </div>
                  <span className="text-[10px]" style={{ color: muted }}>
                    {s.mes}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex gap-3 mt-3 text-[10px]" style={{ color: muted }}>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm" style={{ background: '#D4AF37' }} /> Petições
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-sm"
                  style={{ background: isLight ? '#94A3B8' : '#64748B' }}
                />{' '}
                Tarefas
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-sm"
                  style={{ background: isLight ? '#CBD5E1' : '#475569' }}
                />{' '}
                Clientes
              </span>
            </div>
          </div>

          <div className="rounded-2xl p-4" style={{ background: cardBg, border }}>
            <div className="text-sm font-semibold mb-3" style={{ color: title }}>
              Ranking de membros (mês)
            </div>
            {ranking.length === 0 ? (
              <p className="text-sm" style={{ color: muted }}>
                Sem dados ainda.
              </p>
            ) : (
              <ol className="space-y-2">
                {ranking.slice(0, 10).map((r, i) => (
                  <li
                    key={r.lawyer_id}
                    className="flex items-center gap-2 text-sm"
                    style={{ color: title }}
                  >
                    <span className="w-5 text-xs" style={{ color: muted }}>
                      {i + 1}.
                    </span>
                    <span className="flex-1 truncate">{r.name}</span>
                    <span className="text-xs" style={{ color: muted }}>
                      {r.peticoes} pet. · {r.tarefas} tar.
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}

      {tab === 'config' && (
        <div className="rounded-2xl p-4 space-y-4" style={{ background: cardBg, border }}>
          <div>
            <div className="text-sm font-semibold mb-2" style={{ color: title }}>
              Cargos desta unidade
            </div>
            <ul className="space-y-1 mb-2">
              {roles.map((r) => (
                <li key={r.id} className="text-sm flex items-center gap-2" style={{ color: title }}>
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ background: r.cor || '#D4AF37' }}
                  />
                  {r.nome}
                  {r.is_system ? (
                    <span className="text-[10px]" style={{ color: muted }}>
                      sistema
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
            <p className="text-xs" style={{ color: muted }}>
              Para editar permissões dos cargos, use{' '}
              <a href="/institucional?tab=cargos" style={{ color: '#D4AF37' }}>
                Institucional → Cargos
              </a>{' '}
              no escritório ativo, ou Minha Equipe.
            </p>
          </div>

          {isFilial && (
            <div className="space-y-3 pt-2" style={{ borderTop: border }}>
              <label className="flex items-center gap-2 text-sm" style={{ color: title }}>
                <input
                  type="checkbox"
                  checked={form.herda_modelos_matriz}
                  disabled={!podeEditar}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, herda_modelos_matriz: e.target.checked }))
                  }
                />
                Herdar modelos da matriz
              </label>
              <label className="flex items-center gap-2 text-sm" style={{ color: title }}>
                <input
                  type="checkbox"
                  checked={form.herda_checklists_matriz}
                  disabled={!podeEditar}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, herda_checklists_matriz: e.target.checked }))
                  }
                />
                Herdar checklists da matriz
              </label>
              {podeEditar && (
                <button
                  type="button"
                  onClick={() => void salvarConfig()}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl text-sm font-semibold"
                  style={{ background: '#D4AF37', color: '#1A1508' }}
                >
                  Salvar configurações
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {matriz && (
        <FilialModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          isLight={isLight}
          matriz={matriz}
          membros={membrosOpcao}
          editing={office}
          onSaved={() => void load()}
        />
      )}
    </PageContainer>
  )
}
