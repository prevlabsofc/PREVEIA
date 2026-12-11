'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { motion } from 'framer-motion'
import { Building2, Shield, UserRound, Users } from 'lucide-react'
import { AdvogadoTab } from '@/components/institucional/AdvogadoTab'
import { CargosPermissoesTab } from '@/components/institucional/CargosPermissoesTab'
import {
  EscritorioForm,
  type EscritorioFormState,
} from '@/components/institucional/EscritorioForm'
import {
  EquipeTab,
  type EquipeMember,
  type InviteRow,
} from '@/components/institucional/EquipeTab'
import {
  MembroPerfilPanel,
  type MembroPerfil,
} from '@/components/institucional/MembroPerfilPanel'
import { mascaraCEP } from '@/lib/formatar-endereco'
import {
  cnpjSomenteDigitos,
  legacyToOfficeRole,
  mascaraCNPJ,
  type Office,
} from '@/lib/escritorio'
import { mascaraWhatsApp } from '@/lib/mascaras-contato'
import { nomeExibicao } from '@/lib/nome-exibicao'
import { can, type CanContext, type OfficeRoleRow } from '@/lib/permissions/can'
import {
  carregarPermissoesUsuario,
  ensureDefaultRoles,
  listarCargosEscritorio,
} from '@/lib/permissions/office-roles'
import { criarEscritorioParaDono } from '@/lib/criar-escritorio'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type TabId = 'escritorio' | 'advogado' | 'equipe' | 'cargos'

const emptyForm: EscritorioFormState = {
  nome: '',
  cnpj: '',
  oab_sociedade: '',
  logo_url: '',
  cep: '',
  logradouro: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  uf: 'SP',
  email_intimacao: '',
  email_comercial: '',
  telefone: '',
}

function officeToForm(o: Office): EscritorioFormState {
  return {
    nome: o.nome || '',
    cnpj: o.cnpj ? mascaraCNPJ(o.cnpj) : '',
    oab_sociedade: o.oab_sociedade || '',
    logo_url: o.logo_url || '',
    cep: o.cep ? mascaraCEP(o.cep) : '',
    logradouro: o.logradouro || '',
    numero: o.numero || '',
    complemento: o.complemento || '',
    bairro: o.bairro || '',
    cidade: o.cidade || '',
    uf: (o.uf || 'SP').toUpperCase(),
    email_intimacao: o.email_intimacao || '',
    email_comercial: o.email_comercial || '',
    telefone: o.telefone || '',
  }
}

export default function InstitucionalPage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [isLight, setIsLight] = useState(false)
  const [tab, setTab] = useState<TabId>('escritorio')
  const [isDono, setIsDono] = useState(false)
  const [canCtx, setCanCtx] = useState<CanContext>({ isDono: false, permissions: {} })
  const [officeId, setOfficeId] = useState<string | null>(null)
  const [officeNome, setOfficeNome] = useState('')
  const [teamName, setTeamName] = useState('Equipe')
  const [form, setForm] = useState<EscritorioFormState>(emptyForm)
  const [mesmoEmail, setMesmoEmail] = useState(true)
  const [members, setMembers] = useState<EquipeMember[]>([])
  const [perfis, setPerfis] = useState<Record<string, MembroPerfil>>({})
  const [roles, setRoles] = useState<OfficeRoleRow[]>([])
  const [invites, setInvites] = useState<InviteRow[]>([])
  const [meId, setMeId] = useState<string | null>(null)
  const [meLawyer, setMeLawyer] = useState<Record<string, unknown> | null>(null)
  const [advForm, setAdvForm] = useState<Record<string, unknown>>({})
  const [perfilAberto, setPerfilAberto] = useState<string | null>(null)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const t = params.get('tab') as TabId | null
    if (t && ['escritorio', 'advogado', 'equipe', 'cargos'].includes(t)) setTab(t)
  }, [])

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      setLoading(false)
      return
    }
    setMeId(user.id)

    const { data: me } = await supabase.from('lawyers').select('*').eq('id', user.id).single()
    if (!me) {
      setLoading(false)
      return
    }

    setMeLawyer(me)
    const wa = me.whatsapp || me.phone || ''
    setAdvForm({
      ...me,
      email: user.email || me.email || '',
      whatsapp: wa ? mascaraWhatsApp(String(wa)) : '',
      endereco_mesmo_escritorio: me.endereco_mesmo_escritorio !== false,
      endereco_cep: me.endereco_cep || '',
      endereco_logradouro: me.endereco_logradouro || '',
      endereco_numero: me.endereco_numero || '',
      endereco_complemento: me.endereco_complemento || '',
      endereco_bairro: me.endereco_bairro || '',
      endereco_cidade: me.endereco_cidade || '',
      endereco_uf: me.endereco_uf || me.estado || '',
    })

    let oid = me.office_id as string | null
    setIsDono(legacyToOfficeRole(me.office_role) === 'dono')

    let precisaCriarOffice = !oid || oid === me.id
    if (oid && oid !== me.id) {
      const { data: officeExiste } = await supabase
        .from('offices')
        .select('id')
        .eq('id', oid)
        .maybeSingle()
      if (!officeExiste) precisaCriarOffice = true
    }

    if (precisaCriarOffice) {
      const { officeId: created } = await criarEscritorioParaDono(supabase, me)
      oid = created
      if (created) setIsDono(true)
    }

    if (!oid) {
      setLoading(false)
      return
    }

    setOfficeId(oid)
    await ensureDefaultRoles(supabase, oid)

    const perms = await carregarPermissoesUsuario(supabase, user.id)
    setIsDono(perms.isDono)
    setCanCtx(perms.context)

    const [{ data: office }, { data: memRows }, rolesList, { data: inviteRows }] =
      await Promise.all([
        supabase.from('offices').select('*').eq('id', oid).maybeSingle(),
        supabase
          .from('office_members')
          .select('office_id, lawyer_id, role, role_id, display_name, created_at')
          .eq('office_id', oid),
        listarCargosEscritorio(supabase, oid),
        supabase
          .from('office_invites')
          .select(
            'id, code, email, role_id, invite_type, status, expires_at, created_at, used',
          )
          .eq('office_id', oid)
          .order('created_at', { ascending: false }),
      ])

    setRoles(rolesList)
    setInvites((inviteRows || []) as InviteRow[])

    if (office) {
      const f = officeToForm(office as Office)
      setForm(f)
      setOfficeNome(f.nome)
      setTeamName((office as Office).team_name || 'Equipe')
      setMesmoEmail(
        !f.email_comercial ||
          !f.email_intimacao ||
          f.email_comercial.trim().toLowerCase() === f.email_intimacao.trim().toLowerCase(),
      )
      const meuPapel = (memRows || []).find((m) => m.lawyer_id === user.id)
      if (meuPapel) setIsDono(meuPapel.role === 'dono')
    }

    const rolesById = new Map(rolesList.map((r) => [r.id, r]))
    const lawyerIds = (memRows || []).map((m) => m.lawyer_id)
    const perfilMap: Record<string, MembroPerfil> = {}
    const memberList: EquipeMember[] = []

    if (lawyerIds.length > 0) {
      const [{ data: lawyers }, { data: oabs }] = await Promise.all([
        supabase
          .from('lawyers')
          .select(
            'id, name, email, whatsapp, phone, oab_number, oab_uf, selfie_url, logo_url, office_name',
          )
          .in('id', lawyerIds),
        supabase
          .from('lawyer_oabs')
          .select('lawyer_id, numero, uf, is_principal')
          .in('lawyer_id', lawyerIds),
      ])
      const byId = new Map((lawyers || []).map((l) => [l.id, l]))
      const oabsByLawyer = new Map<string, { numero: string; uf: string; principal?: boolean }[]>()
      for (const o of oabs || []) {
        const list = oabsByLawyer.get(o.lawyer_id) || []
        list.push({
          numero: String(o.numero || ''),
          uf: String(o.uf || ''),
          principal: !!o.is_principal,
        })
        oabsByLawyer.set(o.lawyer_id, list)
      }

      for (const m of memRows || []) {
        const l = byId.get(m.lawyer_id)
        const role = m.role_id ? rolesById.get(m.role_id) : undefined
        const display = nomeExibicao({
          display_name: m.display_name,
          name: l?.name,
          email: l?.email,
          office_name: office?.nome || l?.office_name,
        })
        memberList.push({
          lawyer_id: m.lawyer_id,
          role: m.role === 'dono' ? 'dono' : 'advogado',
          role_id: m.role_id || null,
          role_nome: role?.nome || null,
          role_cor: role?.cor || null,
          name: display,
          email: l?.email || '',
          oab_number: l?.oab_number || '',
          oab_uf: l?.oab_uf || '',
        })
        perfilMap[m.lawyer_id] = {
          lawyer_id: m.lawyer_id,
          name: l?.name || '',
          display_name: m.display_name || null,
          email: l?.email || '',
          whatsapp: l?.whatsapp || l?.phone || null,
          selfie_url: l?.selfie_url || null,
          logo_url: l?.logo_url || null,
          oab_number: l?.oab_number || '',
          oab_uf: l?.oab_uf || '',
          oabs: oabsByLawyer.get(m.lawyer_id) || [],
          role: m.role === 'dono' ? 'dono' : 'advogado',
          role_id: m.role_id || null,
          role_nome: role?.nome || null,
          role_cor: role?.cor || null,
          joined_at: m.created_at || null,
          office_nome: office?.nome || null,
          team_name: (office as Office | null)?.team_name || null,
        }
      }
    }

    setMembers(memberList)
    setPerfis(perfilMap)
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  function setField<K extends keyof EscritorioFormState>(k: K, v: EscritorioFormState[K]) {
    setForm((f) => {
      const next = { ...f, [k]: v }
      if (k === 'email_intimacao' && mesmoEmail) next.email_comercial = String(v)
      return next
    })
  }

  function setAdv(k: string, v: unknown) {
    setAdvForm((f) => ({ ...f, [k]: v }))
  }

  async function uploadLogo(file: File) {
    if (!officeId || !meId || !can(canCtx, 'edit_office')) return
    if (!file.type.startsWith('image/')) {
      alert('Envie uma imagem (PNG, JPG, WebP…).')
      return
    }
    setUploading(true)
    const ext = file.name.split('.').pop() || 'png'
    const path = `${meId}/office-logo.${ext}`
    const { error } = await supabase.storage.from('logos').upload(path, file, { upsert: true })
    if (error) {
      setUploading(false)
      alert('Erro no upload: ' + error.message)
      return
    }
    const { data: pub } = supabase.storage.from('logos').getPublicUrl(path)
    const url = `${pub.publicUrl}?t=${Date.now()}`
    setField('logo_url', url)
    await supabase.from('offices').update({ logo_url: url }).eq('id', officeId)
    setUploading(false)
  }

  async function salvar() {
    if (!officeId || !can(canCtx, 'edit_office')) return
    setSaving(true)
    const emailComercial = mesmoEmail ? form.email_intimacao : form.email_comercial
    const { error } = await supabase
      .from('offices')
      .update({
        nome: form.nome.trim(),
        cnpj: cnpjSomenteDigitos(form.cnpj) || null,
        oab_sociedade: form.oab_sociedade.trim() || null,
        logo_url: form.logo_url || null,
        cep: form.cep.replace(/\D/g, '') || null,
        logradouro: form.logradouro.trim() || null,
        numero: form.numero.trim() || null,
        complemento: form.complemento.trim() || null,
        bairro: form.bairro.trim() || null,
        cidade: form.cidade.trim() || null,
        uf: form.uf.trim().toUpperCase() || null,
        email_intimacao: form.email_intimacao.trim() || null,
        email_comercial: emailComercial.trim() || null,
        telefone: form.telefone.trim() || null,
      })
      .eq('id', officeId)

    if (!error && meId) {
      await supabase
        .from('lawyers')
        .update({ office_name: form.nome.trim() || null })
        .eq('id', meId)
    }

    setSaving(false)
    if (error) {
      alert('Erro ao salvar: ' + error.message)
      return
    }
    setOfficeNome(form.nome.trim())
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const memberCounts = useMemo(() => {
    const map: Record<string, number> = {}
    for (const m of members) {
      if (m.role_id) map[m.role_id] = (map[m.role_id] || 0) + 1
    }
    return map
  }, [members])

  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const canEditOffice = can(canCtx, 'edit_office')

  const tabs: { id: TabId; label: string; icon: typeof Building2; show?: boolean }[] = [
    { id: 'escritorio', label: 'Escritório', icon: Building2 },
    { id: 'advogado', label: 'Advogado', icon: UserRound },
    { id: 'equipe', label: 'Equipe', icon: Users },
    { id: 'cargos', label: 'Cargos e permissões', icon: Shield, show: isDono },
  ]

  if (loading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div
          className="w-8 h-8 rounded-full border-2 animate-spin"
          style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
        />
      </div>
    )
  }

  return (
    <div
      className="p-4 md:p-8 w-full max-w-none"
      style={{ background: isLight ? '#F8F8F8' : 'transparent' }}
    >
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
        <h1 className="text-3xl font-black mb-1" style={{ color: title }}>
          Dados <span className="text-gradient-gold">Institucionais</span>
        </h1>
        <p style={{ color: muted }}>
          Escritório, perfil, equipe e permissões em um só lugar.
        </p>
      </motion.div>

      <div className="flex flex-wrap gap-2 mb-6">
        {tabs
          .filter((t) => t.show !== false)
          .map((t) => {
            const active = tab === t.id
            const Icon = t.icon
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id)
                  const url = new URL(window.location.href)
                  url.searchParams.set('tab', t.id)
                  window.history.replaceState({}, '', url.toString())
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors"
                style={{
                  background: active ? 'rgba(212,175,55,0.15)' : isLight ? '#FFFFFF' : 'rgba(255,255,255,0.03)',
                  border: active
                    ? '1px solid rgba(212,175,55,0.45)'
                    : isLight
                      ? '1px solid #EDEDED'
                      : '1px solid rgba(255,255,255,0.06)',
                  color: active ? '#D4AF37' : muted,
                }}
              >
                <Icon size={15} />
                {t.label}
              </button>
            )
          })}
      </div>

      <div className="grid grid-cols-1 gap-6">
        {tab === 'escritorio' && (
          <EscritorioForm
            form={form}
            setForm={setForm}
            setField={setField}
            mesmoEmail={mesmoEmail}
            setMesmoEmail={setMesmoEmail}
            readOnly={!canEditOffice}
            isLight={isLight}
            uploading={uploading}
            onUploadLogo={(f) => void uploadLogo(f)}
            saving={saving}
            saved={saved}
            onSalvar={() => void salvar()}
            canEdit={canEditOffice}
          />
        )}

        {tab === 'advogado' && meLawyer && (
          <AdvogadoTab
            me={meLawyer}
            form={advForm}
            set={setAdv}
            setForm={setAdvForm}
            supabase={supabase}
            isLight={isLight}
          />
        )}

        {tab === 'equipe' && officeId && meId && (
          <EquipeTab
            supabase={supabase}
            officeId={officeId}
            meId={meId}
            members={members}
            roles={roles}
            invites={invites}
            teamName={teamName}
            isDono={isDono}
            canCtx={canCtx}
            isLight={isLight}
            onReload={() => void load()}
            onTeamNameSaved={setTeamName}
            onMemberRoleChanged={() => void load()}
            onOpenMember={(id) => setPerfilAberto(id)}
          />
        )}

        {tab === 'cargos' && isDono && officeId && (
          <CargosPermissoesTab
            supabase={supabase}
            officeId={officeId}
            roles={roles}
            memberCounts={memberCounts}
            isLight={isLight}
            onReload={() => void load()}
          />
        )}
      </div>

      {officeId && meId && (
        <MembroPerfilPanel
          open={!!perfilAberto}
          onClose={() => setPerfilAberto(null)}
          membro={perfilAberto ? perfis[perfilAberto] || null : null}
          supabase={supabase}
          officeId={officeId}
          meId={meId}
          isDono={isDono}
          roles={roles}
          isLight={isLight}
          officeName={officeNome}
          onChanged={() => void load()}
        />
      )}
    </div>
  )
}
