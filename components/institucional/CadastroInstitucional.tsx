'use client'
import { showToast } from '@/lib/ui/toast'
import type { Database } from '@/lib/supabase/database.types'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { AdvogadoTab } from '@/components/institucional/AdvogadoTab'
import { CargosPermissoesTab } from '@/components/institucional/CargosPermissoesTab'
import {
  EscritorioForm,
  type EscritorioFormState,
} from '@/components/institucional/EscritorioForm'
import { DadosDocumentosSection } from '@/components/institucional/DadosDocumentosSection'
import {
  type EquipeMember,
  type InviteRow,
} from '@/components/institucional/EquipeTab'
import { EquipeResumoTab } from '@/components/institucional/EquipeResumoTab'
import {
  MembroPerfilPanel,
  type MembroPerfil,
} from '@/components/institucional/MembroPerfilPanel'
import { InstitucionalStepFooter } from '@/components/institucional/InstitucionalStepFooter'
import {
  InstitucionalStepsNav,
  type StepDef,
} from '@/components/institucional/InstitucionalStepsNav'
import { mascaraCEP } from '@/lib/formatar-endereco'
import {
  cnpjSomenteDigitos,
  isTipoAutonomo,
  legacyToOfficeRole,
  logoEscritorioUsuario,
  mascaraCNPJ,
  normalizarTipoAtuacao,
  type Office,
  type TipoAtuacao,
} from '@/lib/escritorio'
import { TipoAtuacaoSegmented } from '@/components/institucional/TipoAtuacaoSegmented'
import {
  aplicarTipoAtuacao,
  contarOutrosMembrosAtivos,
} from '@/lib/tipo-atuacao'
import { avaliarSituacaoEquipe, textoFazParteDoEscritorio } from '@/lib/equipe'
import { mascaraWhatsApp } from '@/lib/mascaras-contato'
import { nomeExibicao } from '@/lib/nome-exibicao'
import { resolverCorCargo } from '@/lib/role-color'
import { mascaraCPF } from '@/lib/validar-form-peticao'
import { TabTransition } from '@/components/motion/TabTransition'
import { FadeUp } from '@/components/motion/Stagger'
import { can, type CanContext, type OfficeRoleRow } from '@/lib/permissions/can'
import {
  carregarPermissoesUsuario,
  ensureDefaultRoles,
  listarCargosEscritorio,
} from '@/lib/permissions/office-roles'
import { criarEscritorioParaDono } from '@/lib/criar-escritorio'
import {
  contarEtapasCompletas,
  progressoEtapa,
  type InstitucionalTabId,
} from '@/lib/institucional-progresso'
import { calcularProgressoCadastro } from '@/lib/cadastro-progresso'
import {
  limparRetornoCadastro,
  limparSnoozeModalCadastro,
  marcarCadastroRecemCompleto,
  lerRetornoCadastro,
} from '@/lib/cadastro-incompleto'
import { useCadastroIncompleto } from '@/components/cadastro/CadastroIncompletoProvider'
import { useOfficeScopeOptional } from '@/components/office/OfficeProvider'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type TabId = InstitucionalTabId

const emptyForm: EscritorioFormState = {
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
  uf: 'SP',
  email_intimacao: '',
  email_comercial: '',
  telefone: '',
}

const STEP_HINTS: Record<TabId, string> = {
  advogado:
    'Estes dados aparecem na assinatura das petições. Depois, complete o restante do cadastro.',
  escritorio:
    'Dados do escritório, sedes, sócios e logo (timbre / documentos). Depois, convide a equipe.',
  equipe:
    'Veja o resumo da equipe e abra Minha Equipe para convidar e gerenciar membros.',
  cargos:
    'Defina o que cada cargo pode fazer. Ao concluir, seu escritório está pronto.',
}

const STEP_HINTS_MEMBER: Partial<Record<TabId, string>> = {
  advogado:
    'Estes dados aparecem na assinatura das petições. Depois, veja ou convide a equipe.',
  equipe: 'Resumo da equipe do escritório. Use Abrir Minha Equipe para gerenciar.',
}

function officeToForm(o: Office): EscritorioFormState {
  return {
    nome: o.nome || '',
    cnpj: o.cnpj ? mascaraCNPJ(o.cnpj) : '',
    oab_sociedade: o.oab_sociedade || '',
    logo_url: logoEscritorioUsuario(o.logo_url || ''),
    descricao_curta: String(o.descricao_curta || '').slice(0, 60),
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

function mostrarToast(msg: string) {
  const existing = document.getElementById('marple-toast-institucional')
  existing?.remove()
  const toast = document.createElement('div')
  toast.id = 'marple-toast-institucional'
  toast.textContent = msg
  Object.assign(toast.style, {
    position: 'fixed',
    bottom: '24px',
    right: '24px',
    zIndex: '70',
    padding: '12px 16px',
    borderRadius: '12px',
    fontSize: '12px',
    fontWeight: '600',
    maxWidth: '20rem',
    background: 'rgba(40,30,10,0.96)',
    border: '1px solid rgba(212,175,55,0.45)',
    color: '#F0D060',
    boxShadow: '0 12px 40px rgba(0,0,0,0.5)',
  })
  document.body.appendChild(toast)
  window.setTimeout(() => toast.remove(), 3500)
}

type CadastroProps = {
  isLight?: boolean
}

export function CadastroInstitucional({ isLight: isLightProp }: CadastroProps) {
  const router = useRouter()
  const { refresh: refreshCadastroGlobal } = useCadastroIncompleto()
  const officeScope = useOfficeScopeOptional()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [isLightLocal, setIsLightLocal] = useState(false)
  const isLight = isLightProp ?? isLightLocal
  const [tab, setTab] = useState<TabId>('advogado')
  const [highlightCampo, setHighlightCampo] = useState<string | null>(null)
  const [returnTo, setReturnTo] = useState<string | null>(null)
  const cadastroBaselineRef = useRef<'pending' | 'incompleto' | 'completo'>('pending')
  const [isDono, setIsDono] = useState(false)
  const [canCtx, setCanCtx] = useState<CanContext>({ isDono: false, permissions: {} })
  const [officeId, setOfficeId] = useState<string | null>(null)
  const [officeNome, setOfficeNome] = useState('')
  const [tipoAtuacao, setTipoAtuacao] = useState<TipoAtuacao>('autonomo')
  const [trocandoTipo, setTrocandoTipo] = useState(false)
  const [lockedEquipe, setLockedEquipe] = useState(false)
  const [nomeEscritorioEquipe, setNomeEscritorioEquipe] = useState<string | null>(null)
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
  const [meuRoleNome, setMeuRoleNome] = useState<string | null>(null)
  const [nextHintId, setNextHintId] = useState<TabId | null>(null)
  const advSalvarRef = useRef<(() => Promise<boolean>) | null>(null)
  const escritorioValidarRef = useRef<(() => boolean) | null>(null)
  const prevCompletoRef = useRef<Partial<Record<TabId, boolean>>>({})
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (isLightProp != null) return
    const check = () =>
      setIsLightLocal(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
    return () => observer.disconnect()
  }, [isLightProp])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const t = params.get('tab') as TabId | null
    if (t && ['escritorio', 'advogado', 'equipe', 'cargos'].includes(t)) setTab(t)
    const campo = params.get('campo')
    if (campo) setHighlightCampo(campo)
    const ret = params.get('returnTo') || lerRetornoCadastro()
    if (ret) setReturnTo(ret)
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

    const { data: me } = await supabase.from('lawyers').select('*').eq('id', user.id).maybeSingle()
    if (!me) {
      setLoading(false)
      return
    }

    setMeLawyer(me)
    const wa = me.whatsapp || me.phone || ''
    setAdvForm({
      ...me,
      email: user.email || me.email || '',
      cpf: me.cpf ? mascaraCPF(String(me.cpf)) : '',
      whatsapp: wa ? mascaraWhatsApp(String(wa)) : '',
      endereco_mesmo_escritorio: me.endereco_mesmo_escritorio !== false,
      endereco_cep: (me as Record<string, unknown>).endereco_cep as string | null | undefined || '',
      endereco_logradouro: (me as Record<string, unknown>).endereco_logradouro as string | null | undefined || '',
      endereco_numero: (me as Record<string, unknown>).endereco_numero as string | null | undefined || '',
      endereco_complemento: (me as Record<string, unknown>).endereco_complemento as string | null | undefined || '',
      endereco_bairro: (me as Record<string, unknown>).endereco_bairro as string | null | undefined || '',
      endereco_cidade: (me as Record<string, unknown>).endereco_cidade as string | null | undefined || '',
      endereco_uf: (me as Record<string, unknown>).endereco_uf as string | null | undefined || me.estado || '',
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
      const { officeId: created } = await criarEscritorioParaDono(
        supabase,
        me,
        {
          tipo_atuacao: (me as Record<string, unknown>).atuo_sem_sociedade as boolean | null | undefined ? 'autonomo' : 'escritorio',
          onboarding_escritorio_concluido: true,
        },
      )
      oid = created
      if (created) setIsDono(true)
    }

    if (!oid) {
      setLoading(false)
      return
    }

    setOfficeId(oid)
    await ensureDefaultRoles(supabase, oid)

    const [perms, situacao] = await Promise.all([
      carregarPermissoesUsuario(supabase, user.id),
      avaliarSituacaoEquipe(supabase, user.id),
    ])
    setIsDono(perms.isDono)
    setCanCtx(perms.context)
    setMeuRoleNome(perms.role?.nome || null)
    setLockedEquipe(situacao.fazParteDeEquipe)
    setNomeEscritorioEquipe(situacao.nomeEscritorio)
    if (situacao.fazParteDeEquipe) {
      setTipoAtuacao('escritorio')
    }

    const [
      { data: office },
      { data: memRows },
      rolesList,
      { data: inviteRows },
      { data: filiaisRows },
    ] = await Promise.all([
      supabase.from('offices').select('*').eq('id', oid).maybeSingle(),
      supabase
        .from('office_members')
        .select('office_id, lawyer_id, role, role_id, display_name, created_at')
        .eq('office_id', oid),
      listarCargosEscritorio(supabase, oid),
      supabase
        .from('office_invites')
        .select(
          'code, email, role_id, invite_type, status, expires_at, created_at, used',
        )
        .eq('office_id', oid)
        .order('created_at', { ascending: false }),
      supabase.from('offices').select('id').eq('parent_office_id', oid).limit(1),
    ])

    setRoles(rolesList)
    setInvites((inviteRows || []) as unknown as InviteRow[])

    if (office) {
      const of = office as Office
      const f = officeToForm(of)
      if (situacao.fazParteDeEquipe && situacao.nomeEscritorio && !f.nome.trim()) {
        f.nome = situacao.nomeEscritorio
      }
      setForm(f)
      setOfficeNome(
        situacao.fazParteDeEquipe && situacao.nomeEscritorio
          ? situacao.nomeEscritorio
          : f.nome,
      )
      setTipoAtuacao(
        situacao.fazParteDeEquipe
          ? 'escritorio'
          : normalizarTipoAtuacao(
              of.tipo_atuacao ||
                ((me as Record<string, unknown>).atuo_sem_sociedade as boolean | null | undefined ? 'autonomo' : 'escritorio'),
            ),
      )
      setMesmoEmail(
        !f.email_comercial ||
          !f.email_intimacao ||
          f.email_comercial.trim().toLowerCase() === f.email_intimacao.trim().toLowerCase(),
      )
      const ownerIdInst = (office as { owner_id?: string | null } | null)?.owner_id
      if (ownerIdInst === user.id) setIsDono(true)
    }

    const ownerIdInst =
      (office as { owner_id?: string | null } | null)?.owner_id || null
    const officeParentId =
      (office as { parent_office_id?: string | null } | null)?.parent_office_id || null
    const temFiliaisNoGrupo = Boolean(officeParentId || (filiaisRows || []).length > 0)
    const unidadeLabel = temFiliaisNoGrupo
      ? officeParentId
        ? String(office?.nome || 'Filial').trim() || 'Filial'
        : 'Matriz'
      : null
    const rolesById = new Map(rolesList.map((r) => [r.id, r]))
    const lawyerIds = (memRows || []).map((m) => m.lawyer_id)
    const perfilMap: Record<string, MembroPerfil> = {}
    const memberList: EquipeMember[] = []

    if (lawyerIds.length > 0) {
      const meta = user.user_metadata || {}
      const meuFullName =
        (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
        (typeof meta.name === 'string' && meta.name.trim()) ||
        null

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
        const isDonoMem = !!ownerIdInst && m.lawyer_id === ownerIdInst
        // Nome real: lawyers.name; se vazio, e-mail (via nomeExibicao).
        const display = nomeExibicao({
          display_name: m.display_name,
          name: l?.name,
          email: l?.email,
          office_name: office?.nome || l?.office_name,
          full_name: m.lawyer_id === user.id ? meuFullName : null,
        })
        // Só offices.owner_id é "CEO / Dono". Demais: cargo real (não-sistema) ou "Advogado".
        let roleNome: string
        if (isDonoMem) {
          roleNome = 'CEO / Dono'
        } else if (
          role?.nome &&
          role.nome.toLowerCase() !== 'ceo / dono' &&
          role.nome.toLowerCase() !== 'dono'
        ) {
          roleNome = role.nome
        } else if (m.role === 'gestor') {
          roleNome = 'Gestor'
        } else {
          roleNome = 'Advogado'
        }
        const roleCor = resolverCorCargo({
          isOwner: isDonoMem,
          roleCor: role?.cor || null,
        })
        memberList.push({
          lawyer_id: m.lawyer_id,
          role: isDonoMem ? 'dono' : 'advogado',
          role_id: m.role_id || null,
          role_nome: roleNome,
          role_cor: roleCor,
          role_nivel: isDonoMem ? Number.MAX_SAFE_INTEGER : role?.nivel ?? 0,
          selfie_url: l?.selfie_url || null,
          unidade: unidadeLabel,
          name: display || l?.email || '—',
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
          role: isDonoMem ? 'dono' : 'advogado',
          role_id: m.role_id || null,
          role_nome: roleNome,
          role_cor: roleCor,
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

  async function salvar(): Promise<boolean> {
    if (!officeId || !meId || !can(canCtx, 'edit_office')) return false
    setSaving(true)
    const emailComercial = mesmoEmail ? form.email_intimacao : form.email_comercial
    const nomeAdv = String(advForm.name || meLawyer?.name || '').trim()
    const cnpjDigits = cnpjSomenteDigitos(form.cnpj)
    if (tipoAtuacao === 'escritorio' && cnpjDigits.length > 0 && cnpjDigits.length !== 14) {
      setSaving(false)
      showToast('CNPJ incompleto.')
      return false
    }
    const patch: Record<string, unknown> = {
      tipo_atuacao: tipoAtuacao,
      onboarding_escritorio_concluido: true,
    }
    if (tipoAtuacao === 'escritorio') {
      Object.assign(patch, {
        nome: form.nome.trim(),
        cnpj: cnpjDigits || null,
        oab_sociedade: form.oab_sociedade.trim() || null,
        logo_url: form.logo_url.trim() || null,
        descricao_curta: String(form.descricao_curta || '').trim().slice(0, 60) || null,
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
    } else if (nomeAdv) {
      patch.nome = nomeAdv
    }

    const { error } = await aplicarTipoAtuacao(supabase, {
      officeId,
      lawyerId: meId,
      tipo: tipoAtuacao,
      onboardingConcluido: true,
      officePatch: patch,
      nomeAdvogado: nomeAdv,
    })

    setSaving(false)
    if (error) {
      showToast(error)
      return false
    }
    setOfficeNome(
      tipoAtuacao === 'escritorio' ? form.nome.trim() : nomeAdv || form.nome.trim(),
    )
    setMeLawyer((prev) =>
      prev
        ? {
            ...prev,
            atuo_sem_sociedade: tipoAtuacao === 'autonomo',
            office_name:
              tipoAtuacao === 'escritorio' ? form.nome.trim() : nomeAdv || prev.office_name,
          }
        : prev,
    )
    if (typeof window !== 'undefined') {
      // salvarEscritorioRpc já emite office/profile-updated; refresh legado + scope
      window.dispatchEvent(new Event('marple:escritorio-refresh'))
    }
    void officeScope?.refreshOffices?.()
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    return true
  }

  async function onChangeTipoAtuacao(next: TipoAtuacao) {
    if (lockedEquipe) return
    if (next === tipoAtuacao || !canEditOffice || !officeId || !meId) return

    if (next === 'autonomo') {
      if (!isDono) {
        showToast('Só o dono pode mudar para autônomo.')
        return
      }
      const outros = await contarOutrosMembrosAtivos(supabase, officeId, meId)
      if (outros > 0) {
        showToast('Remova os membros antes de mudar para escritório autônomo.')
        return
      }
      const ok = window.confirm(
        'Mudar para Escritório autônomo? O cabeçalho das petições passará a usar seus dados pessoais. Confirma?',
      )
      if (!ok) return
    }

    setTrocandoTipo(true)
    const nomeAdv = String(advForm.name || meLawyer?.name || '').trim()
    const officePatch: Record<string, unknown> =
      next === 'escritorio'
        ? {
            nome: form.nome.trim() || nomeAdv || 'Escritório',
          }
        : { nome: nomeAdv || form.nome.trim() || 'Advogado' }

    // Pré-preenche formulário do escritório com dados do advogado ao sair do autônomo
    // (inclui logo: migrada para offices.logo_url em aplicarTipoAtuacao).
    if (next === 'escritorio') {
      const logoAdv = String(advForm.logo_url || meLawyer?.logo_url || '').trim()
      setForm((f) => ({
        ...f,
        nome: f.nome.trim() || nomeAdv || f.nome,
        email_intimacao: f.email_intimacao || String(advForm.email || meLawyer?.email || ''),
        telefone:
          f.telefone ||
          String(advForm.whatsapp || meLawyer?.whatsapp || meLawyer?.phone || ''),
        cidade: f.cidade || String(advForm.cidade || meLawyer?.cidade || ''),
        uf: f.uf || String(advForm.estado || meLawyer?.estado || 'SP'),
        logo_url: f.logo_url.trim() || logoAdv || f.logo_url,
      }))
    }

    const { error } = await aplicarTipoAtuacao(supabase, {
      officeId,
      lawyerId: meId,
      tipo: next,
      onboardingConcluido: true,
      officePatch,
      nomeAdvogado: nomeAdv,
    })
    setTrocandoTipo(false)
    if (error) {
      showToast(error)
      return
    }
    setTipoAtuacao(next)
    setMeLawyer((prev) =>
      prev ? { ...prev, atuo_sem_sociedade: next === 'autonomo' } : prev,
    )
    if (next === 'autonomo') {
      goTab('advogado')
    } else {
      goTab('escritorio')
    }
    showToast(
      next === 'autonomo'
        ? 'Definido como escritório autônomo.'
        : 'Definido como escritório com equipe.',
    )
  }

  const memberCounts = useMemo(() => {
    const map: Record<string, number> = {}
    for (const m of members) {
      if (m.role_id) map[m.role_id] = (map[m.role_id] || 0) + 1
    }
    return map
  }, [members])

  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const canEditOffice = can(canCtx, 'edit_office')
  const ehAutonomo = !lockedEquipe && tipoAtuacao === 'autonomo'
  /** Fluxo com “Concluir configuração” (dono vê Cargos). */
  const isDonoFlow = isDono

  const visibleSteps = useMemo((): StepDef[] => {
    const steps: StepDef[] = []
    let n = 1
    // Ordem: Advogado → (Escritório se não autônomo) → Equipe → Cargos
    steps.push({ id: 'advogado', label: 'Advogado', shortLabel: 'Advogado', number: n++ })
    if ((canEditOffice || lockedEquipe) && !ehAutonomo) {
      steps.push({
        id: 'escritorio',
        label: 'Escritório',
        shortLabel: 'Escritório',
        number: n++,
      })
    }
    steps.push({ id: 'equipe', label: 'Equipe', shortLabel: 'Equipe', number: n++ })
    if (isDono) {
      steps.push({
        id: 'cargos',
        label: 'Cargos e permissões',
        shortLabel: 'Cargos',
        number: n++,
      })
    }
    return steps
  }, [canEditOffice, isDono, ehAutonomo, lockedEquipe])

  const progressoCtx = useMemo(
    () => ({
      form: {
        ...form,
        atuo_sem_sociedade: ehAutonomo || isTipoAutonomo(
          { tipo_atuacao: tipoAtuacao },
          (meLawyer as { atuo_sem_sociedade?: boolean } | null)?.atuo_sem_sociedade === true,
        ),
      },
      lawyer: { ...meLawyer, ...advForm },
      memberCount: members.length,
      inviteCount: invites.length,
      roleCount: roles.length,
    }),
    [form, meLawyer, advForm, members.length, invites.length, roles.length, ehAutonomo, tipoAtuacao],
  )

  const etapas = useMemo(
    () => visibleSteps.map((s) => progressoEtapa(s.id, progressoCtx)),
    [visibleSteps, progressoCtx],
  )

  const { feitas, total } = useMemo(() => contarEtapasCompletas(etapas), [etapas])

  // Ao completar os 5 obrigatórios Marple (vindo de incompleto), volta à origem com toast.
  useEffect(() => {
    if (loading || !meLawyer) return
    const prog = calcularProgressoCadastro({
      lawyer: { ...meLawyer, ...advForm },
      office: {
        nome: form.nome,
        cep: form.cep,
        logradouro: form.logradouro,
        cidade: form.cidade,
        uf: form.uf,
        email_intimacao: form.email_intimacao,
      },
      oabs: [
        {
          numero: String(advForm.oab_number || meLawyer.oab_number || ''),
          uf: String(advForm.oab_uf || meLawyer.oab_uf || ''),
          is_principal: true,
        },
      ],
    })
    if (cadastroBaselineRef.current === 'pending') {
      cadastroBaselineRef.current = prog.completo ? 'completo' : 'incompleto'
      return
    }
    if (cadastroBaselineRef.current !== 'incompleto') return
    if (!prog.completo) return
    cadastroBaselineRef.current = 'completo'
    marcarCadastroRecemCompleto()
    limparSnoozeModalCadastro()
    void refreshCadastroGlobal()
    const destino = returnTo || lerRetornoCadastro() || '/dashboard'
    limparRetornoCadastro()
    router.push(destino)
  }, [loading, meLawyer, advForm, form, returnTo, router, refreshCadastroGlobal])

  useEffect(() => {
    const atual = etapas.find((e) => e.id === tab)
    if (!atual) return
    const was = prevCompletoRef.current[tab]
    prevCompletoRef.current[tab] = atual.completo
    if (was === false && atual.completo) {
      const idx = visibleSteps.findIndex((s) => s.id === tab)
      const next = visibleSteps[idx + 1]
      if (next) {
        setNextHintId(next.id)
        if (hintTimerRef.current) clearTimeout(hintTimerRef.current)
        hintTimerRef.current = setTimeout(() => setNextHintId(null), 4500)
      }
    }
  }, [etapas, tab, visibleSteps])

  useEffect(() => {
    return () => {
      if (hintTimerRef.current) clearTimeout(hintTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!visibleSteps.some((s) => s.id === tab) && visibleSteps[0]) {
      setTab(visibleSteps[0].id)
    }
  }, [visibleSteps, tab])

  function goTab(id: TabId) {
    setTab(id)
    const url = new URL(window.location.href)
    url.searchParams.set('tab', id)
    window.history.replaceState({}, '', url.toString())
  }

  function tabAnterior(): TabId | null {
    const idx = visibleSteps.findIndex((s) => s.id === tab)
    return idx > 0 ? visibleSteps[idx - 1].id : null
  }

  function tabProxima(): TabId | null {
    const idx = visibleSteps.findIndex((s) => s.id === tab)
    return idx >= 0 && idx < visibleSteps.length - 1 ? visibleSteps[idx + 1].id : null
  }

  async function onPrimary() {
    if (tab === 'advogado') {
      setSaving(true)
      const ok = (await advSalvarRef.current?.()) ?? true
      setSaving(false)
      if (!ok) return
      setMeLawyer((prev) => ({ ...(prev || {}), ...advForm }))
      if (ehAutonomo && canEditOffice) {
        await salvar()
      }
      const next = tabProxima()
      if (next) goTab(next)
      else {
        mostrarToast('Perfil atualizado!')
        router.push('/dashboard')
      }
      return
    }
    if (tab === 'escritorio') {
      if (escritorioValidarRef.current && !escritorioValidarRef.current()) return
      const ok = await salvar()
      if (!ok) return
      const next = tabProxima()
      if (next) goTab(next)
      return
    }
    if (tab === 'equipe') {
      if (isDono) {
        goTab('cargos')
      } else {
        mostrarToast('Cadastro atualizado!')
        router.push('/dashboard')
      }
      return
    }
    if (tab === 'cargos') {
      mostrarToast('Configuração concluída!')
      router.push('/dashboard')
    }
  }

  const hint = isDonoFlow ? STEP_HINTS[tab] : STEP_HINTS_MEMBER[tab] || STEP_HINTS[tab]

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

  const backId = tabAnterior()

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {canEditOffice || lockedEquipe ? (
        <FadeUp index={0}>
          <div className="mb-5">
            <TipoAtuacaoSegmented
              value={lockedEquipe ? 'escritorio' : tipoAtuacao}
              onChange={(v) => void onChangeTipoAtuacao(v)}
              disabled={trocandoTipo || saving || lockedEquipe}
              isLight={isLight}
              lockedEquipe={lockedEquipe}
              nomeEscritorioEquipe={nomeEscritorioEquipe || officeNome || null}
            />
          </div>
        </FadeUp>
      ) : null}

      <FadeUp index={1}>
        <InstitucionalStepsNav
          steps={visibleSteps}
          activeId={tab}
          etapas={etapas}
          feitas={feitas}
          total={total}
          isLight={isLight}
          nextHintId={nextHintId}
          onSelect={goTab}
        />
      </FadeUp>

      <FadeUp index={2}>
        <div
          className="mb-4 rounded-xl px-4 py-3 text-sm"
          style={{
            background: isLight ? 'rgba(212,175,55,0.07)' : 'rgba(212,175,55,0.06)',
            border: '1px solid rgba(212,175,55,0.2)',
            color: muted,
          }}
        >
          {ehAutonomo
            ? 'Como autônomo, o cabeçalho das petições usa seu nome, OAB, contato e endereço. Equipe e cargos ficam disponíveis se você evoluir para Escritório.'
            : hint}
        </div>
      </FadeUp>

      <TabTransition tabKey={tab} className="grid grid-cols-1 gap-6 flex-1 pb-2">
        {tab === 'advogado' && meLawyer && (
          <AdvogadoTab
            me={meLawyer}
            form={advForm}
            set={setAdv}
            setForm={setAdvForm}
            supabase={supabase}
            isLight={isLight}
            hideSalvar
            highlightCampo={highlightCampo}
            showLogo={ehAutonomo}
            mirrorOfficeId={ehAutonomo ? officeId : null}
            onBindSalvar={(fn) => {
              advSalvarRef.current = fn
            }}
          />
        )}

        {tab === 'escritorio' && (canEditOffice || lockedEquipe) && !ehAutonomo && (
          <>
            <EscritorioForm
              form={form}
              setForm={setForm}
              setField={setField}
              mesmoEmail={mesmoEmail}
              setMesmoEmail={setMesmoEmail}
              readOnly={!canEditOffice}
              isLight={isLight}
              saving={saving}
              saved={saved}
              onSalvar={() => void salvar()}
              canEdit={canEditOffice}
              hideSalvar
              highlightCampo={highlightCampo}
              officeId={officeId}
              avisoEquipe={
                lockedEquipe
                  ? textoFazParteDoEscritorio(
                      nomeEscritorioEquipe || form.nome || officeNome,
                    )
                  : null
              }
              onBindValidar={(fn) => {
                escritorioValidarRef.current = fn
              }}
            />
            <DadosDocumentosSection
              officeId={officeId}
              supabase={supabase}
              canEdit={canEditOffice}
              isLight={isLight}
              readOnly={!canEditOffice || lockedEquipe}
            />
          </>
        )}

        {tab === 'equipe' && (
          <EquipeResumoTab
            members={members}
            invites={invites}
            isLight={isLight}
            meId={meId}
            officeNome={officeNome || (ehAutonomo ? 'Seu escritório' : '')}
            onVerPerfil={(id) => setPerfilAberto(id)}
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
      </TabTransition>

      <InstitucionalStepFooter
        tab={tab}
        isDonoFlow={isDonoFlow}
        isLight={isLight}
        saving={saving}
        isLastStep={!tabProxima()}
        onBack={backId ? () => goTab(backId) : undefined}
        onPrimary={() => void onPrimary()}
        onSkip={
          tab === 'equipe' && isDono
            ? () => goTab('cargos')
            : tab === 'escritorio' || tab === 'advogado'
              ? () => {
                  const next = tabProxima()
                  if (next) goTab(next)
                }
              : undefined
        }
      />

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
          podeApresentar={
            !!perfilAberto &&
            (perfilAberto === meId ||
              isDono ||
              !!canCtx?.isSystemCeo ||
              (meuRoleNome || '').toLowerCase().includes('gestor'))
          }
          podeVerContatoSensivel={
            !!perfilAberto && (perfilAberto === meId || isDono)
          }
        />
      )}
    </div>
  )
}
