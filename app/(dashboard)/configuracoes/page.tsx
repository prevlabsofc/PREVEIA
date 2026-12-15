'use client'
import { showToast } from '@/lib/ui/toast'
import { useEffect, useState, useRef } from 'react'
import Link from 'next/link'
import { createBrowserClient } from '@supabase/ssr'
import { User, Briefcase, Building2, PenTool, Percent, Lock, Upload, Check, Loader2, Settings, Image as ImageIcon, LayoutGrid, CreditCard, Bell, Link2, Unlink, Compass, HardDrive, FileText, Shield, MessageSquare } from 'lucide-react'
import { MarpleLogoIcon } from '@/components/brand/MarpleLogoIcon'
import { useOfficeScopeOptional } from '@/components/providers/OfficeProvider'
import {
  LOGO_ALIGN_UPDATED_EVENT,
  LOGO_MAX_H_PX,
  normalizarLogoAlign,
  readLogoAlign,
  writeLogoAlign,
  type LogoAlign,
} from '@/lib/documento-logo-prefs'
import { GlassCard } from '@/components/GlassCard'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageTitle } from '@/components/ui/PageTitle'
import { ConfiguracoesNavGrupos } from '@/components/configuracoes/ConfiguracoesNavGrupos'
import { TabTransition } from '@/components/motion/TabTransition'
import { FadeUp } from '@/components/motion/Stagger'
import { useRouter } from 'next/navigation'
import { pedirTutorialChat, pedirTutorialNovamente } from '@/lib/tutorial'
import { ModulosEscritorio } from '@/components/configuracoes/ModulosEscritorio'
import { MeusDadosTab } from '@/components/configuracoes/MeusDadosTab'
import { GoogleIcon } from '@/components/auth/GoogleSignInButton'
import { mascaraWhatsApp } from '@/lib/mascaras-contato'
import { UFS_BRASIL } from '@/lib/estados-brasil'
import { carregarAssinaturaEscritorio } from '@/lib/assinatura-escritorio'
import { LogoDropField } from '@/components/media/LogoDropField'
import { AssinaturaDropField } from '@/components/media/AssinaturaDropField'
import { DIAS_ALERTA_SEM_CONTATO_PADRAO } from '@/lib/registrar-contato'
import {
  linkGoogleAccount,
  mensagemErroGoogleOAuth,
} from '@/lib/auth/google-oauth'
import type { UserIdentity } from '@supabase/supabase-js'
import { OabsERegioes } from '@/components/configuracoes/OabsERegioes'
import { NotifPrefsPanel } from '@/components/notifications/NotifPrefsPanel'
import { MemoriaIaTab } from '@/components/configuracoes/MemoriaIaTab'
import { ArmazenamentoTab } from '@/components/configuracoes/ArmazenamentoTab'
import { PrivacidadeDadosTab } from '@/components/configuracoes/PrivacidadeDadosTab'
import { GestaoModelosPreenchimento } from '@/components/modelos-preenchimento/GestaoModelosPreenchimento'
import {
  avaliarSituacaoEquipe,
  textoFazParteDoEscritorio,
} from '@/lib/equipe'
import {
  isTipoAutonomo,
  normalizarTipoAtuacao,
  type TipoAtuacao,
} from '@/lib/escritorio'
import { carregarPermissoesUsuario } from '@/lib/permissions/office-roles'
import { can } from '@/lib/permissions/can'
import { salvarEscritorioRpc } from '@/lib/salvar-escritorio'
import { LAWYERS_COLUNAS_REAIS } from '@/lib/perfil/colunas-lawyers'
import { fetchTutorialChatConcluido } from '@/lib/perfil/fetch-tutorial-chat'
import { useLawyerProfile } from '@/components/providers/ProfileProvider'
import { LoadingGate } from '@/components/layout/LoadingGate'
import {
  SobreEscritorioSection,
  contatoPreviewDeOffice,
} from '@/components/configuracoes/SobreEscritorioSection'
import { formatarEnderecoSobre } from '@/lib/sobre-escritorio/formatar-endereco'
import type { Database } from '@/lib/supabase/database.types'
import type { Tables, TablesUpdate } from '@/lib/supabase/database.types'
import { asDbPatch } from '@/lib/supabase/as-db-patch'
import { CampoPosicaoFolhaRosto } from '@/components/peticao/CampoPosicaoFolhaRosto'
import {
  normalizarPosicaoFolha,
  POSICAO_FOLHA_PADRAO,
} from '@/lib/folha-rosto/posicao'

type LawyerRow = Tables<'lawyers'> & Record<string, unknown>
/** Select sem colunas opcionais (tutorial_chat etc.) — query isolada depois. */
const CONFIG_LAWYER_SELECT = LAWYERS_COLUNAS_REAIS.filter(
  (c) => c !== 'tutorial_chat_concluido',
).join(', ')

const PLANO_NOMES: Record<string, string> = {
  trial: 'Teste',
  starter: 'Autônomo',
  plus: 'Pequeno',
  premium: 'Médio',
  enterprise: 'Enterprise',
}

const supabase = createBrowserClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

// Lista canônica reaproveitada de lib/estados-brasil.ts (também usada nos
// seletores de UF do formulário de clientes).
const UFS = UFS_BRASIL

export default function ConfiguracoesPage() {
  const router = useRouter()
  const { refreshLawyer, patchLawyer } = useLawyerProfile()
  const officeScope = useOfficeScopeOptional()
  const [me, setMe] = useState<LawyerRow | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [loadTick, setLoadTick] = useState(0)
  const [tab, setTab] = useState('pessoal')
  const [highlightCampo, setHighlightCampo] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [form, setForm] = useState<any>({})
  const [corPeticao, setCorPeticao] = useState('#1d4ed8')
  const [newPwd, setNewPwd] = useState('')
  const [currentPwd, setCurrentPwd] = useState('')
  const [confirmPwd, setConfirmPwd] = useState('')
  const [pwdMsg, setPwdMsg] = useState('')
  const [googleLinked, setGoogleLinked] = useState(false)
  const [googleIdentity, setGoogleIdentity] = useState<UserIdentity | null>(null)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [googleMsg, setGoogleMsg] = useState('')
  const [hasPasswordProvider, setHasPasswordProvider] = useState(true)
  const bannerRef = useRef<HTMLInputElement>(null)
  const [assinaturaPreview, setAssinaturaPreview] = useState<string | null>(null)
  const [lockedEquipe, setLockedEquipe] = useState(false)
  const [nomeEscritorioEquipe, setNomeEscritorioEquipe] = useState<string | null>(null)
  const [tipoAtuacao, setTipoAtuacao] = useState<TipoAtuacao>('autonomo')
  const [canEditOfficeLogo, setCanEditOfficeLogo] = useState(false)
  const [logoAlign, setLogoAlign] = useState<LogoAlign>('left')

  const [isLight, setIsLight] = useState(false)
  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    setLogoAlign(readLogoAlign())
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    if (params.get('tab') === tab) return
    params.set('tab', tab)
    router.replace(
      `${window.location.pathname}?${params.toString()}${window.location.hash || ''}`,
      { scroll: false },
    )
  }, [tab, router])

  async function salvarLogoAlign(next: LogoAlign) {
    const align = normalizarLogoAlign(next)
    setLogoAlign(align)
    writeLogoAlign(align)
    const officeId = me?.office_id || officeScope?.currentOffice?.id
    if (officeId) {
      const { error } = await supabase
        .from('offices')
        .update({ logo_align: align } as never)
        .eq('id', officeId)
      if (error) {
        // Coluna pode ainda não existir no banco — cache local já gravado.
        console.warn('[config] logo_align:', error.message)
        showToast('Posição salva neste navegador. Sincronize a migration do escritório.', 'aviso')
        return
      }
      try {
        window.dispatchEvent(new CustomEvent(LOGO_ALIGN_UPDATED_EVENT, { detail: align }))
        window.dispatchEvent(new CustomEvent('marple:office-updated'))
      } catch {
        /* ignore */
      }
    }
    showToast('Posição da logo salva', 'ok')
  }


  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setLoadError(null)
      try {
        const params = new URLSearchParams(window.location.search)
        const tabParam = params.get('tab')
        if (tabParam) setTab(tabParam)
        const hash = window.location.hash.replace(/^#/, '')
        if (!tabParam && hash) setTab(hash)
        const campoParam = params.get('campo')
        if (campoParam) setHighlightCampo(campoParam)

        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
          if (!cancelled) setLoadError('Sessão não encontrada. Faça login de novo.')
          return
        }

        const { data: rawLawyer, error: lawyerErr } = await supabase
          .from('lawyers')
          .select(CONFIG_LAWYER_SELECT)
          .eq('id', user.id)
          .maybeSingle()

        if (lawyerErr) {
          console.error('[configuracoes] lawyers:', lawyerErr.message)
          if (!cancelled) {
            setLoadError('Não foi possível carregar seus dados. Tente de novo.')
          }
          return
        }

        const data = { ...(rawLawyer as LawyerRow | null) } as LawyerRow | null

        // Coluna opcional — query isolada, soft-fail.
        if (data?.id) {
          const chatDone = await fetchTutorialChatConcluido(supabase, data.id)
          if (chatDone !== null) data.tutorial_chat_concluido = chatDone
          const { data: folhaPref } = await supabase
            .from('lawyers')
            .select('folha_rosto_posicao')
            .eq('id', data.id)
            .maybeSingle()
          if (folhaPref?.folha_rosto_posicao) {
            data.folha_rosto_posicao = folhaPref.folha_rosto_posicao
          }
        }

        // Sync email auth → lawyers após confirmação de troca
        if (user.email && data && data.email !== user.email) {
          await supabase.from('lawyers').update({ email: user.email }).eq('id', user.id)
          data.email = user.email
        }

        const situacao = await avaliarSituacaoEquipe(supabase, user.id)
        if (cancelled) return
        setLockedEquipe(situacao.fazParteDeEquipe)
        setNomeEscritorioEquipe(situacao.nomeEscritorio)

        setMe(data)
        const wa = data?.whatsapp || data?.phone || ''
        const officeName =
          (situacao.fazParteDeEquipe && situacao.nomeEscritorio) ||
          data?.office_name ||
          ''
        const extra = (data || {}) as Record<string, unknown>
        setForm({
          ...(data || {}),
          email: user.email || data?.email || '',
          whatsapp: wa ? mascaraWhatsApp(String(wa)) : '',
          office_name: officeName,
          cor_peticao: data?.cor_peticao || '#1d4ed8',
          estilo_peticao: extra.estilo_peticao === 'classico' ? 'classico' : 'moderno',
          folha_rosto_posicao: normalizarPosicaoFolha(
            data?.folha_rosto_posicao || POSICAO_FOLHA_PADRAO,
          ),
          cidade: data?.cidade || '',
          estado: data?.estado || data?.oab_uf || '',
          endereco_mesmo_escritorio: data?.endereco_mesmo_escritorio !== false,
          endereco_cep: (extra.endereco_cep as string) || '',
          endereco_logradouro: (extra.endereco_logradouro as string) || '',
          endereco_numero: (extra.endereco_numero as string) || '',
          endereco_complemento: (extra.endereco_complemento as string) || '',
          endereco_bairro: (extra.endereco_bairro as string) || '',
          endereco_cidade: (extra.endereco_cidade as string) || '',
          endereco_uf: (extra.endereco_uf as string) || data?.estado || '',
          receber_lembretes: extra.receber_lembretes !== false,
        })
        setCorPeticao(data?.cor_peticao || '#1d4ed8')
        if (data?.signature_url) {
          carregarAssinaturaEscritorio(supabase, user.id, { signatureUrl: data.signature_url })
            .then((a) => {
              if (!cancelled) setAssinaturaPreview(a?.dataUrl ?? null)
            })
        }

        if (data?.office_id) {
          const { data: of } = await supabase
            .from('offices')
            .select(
              'id, nome, logo_url, cidade, uf, owner_id, telefone, email_comercial, logradouro, numero, complemento, bairro, cep, logo_align',
            )
            .eq('id', data.office_id)
            .maybeSingle()
          if (of && !cancelled) {
            const tipo = normalizarTipoAtuacao(
              extra.atuo_sem_sociedade ? 'autonomo' : 'escritorio',
            )
            setTipoAtuacao(tipo)
            const officeRow = of as {
              nome?: string | null
              logo_url?: string | null
              cidade?: string | null
              uf?: string | null
              telefone?: string | null
              email_comercial?: string | null
              logradouro?: string | null
              numero?: string | null
              complemento?: string | null
              bairro?: string | null
              cep?: string | null
              logo_align?: string | null
            }
            if (officeRow.logo_align) {
              const align = normalizarLogoAlign(officeRow.logo_align)
              setLogoAlign(align)
              writeLogoAlign(align)
            }
            setForm((f: Record<string, unknown>) => ({
              ...f,
              office_name: officeRow.nome || f.office_name,
              office_logo_url: officeRow.logo_url || '',
              office_descricao_curta: '',
              office_cidade: officeRow.cidade || '',
              office_uf: officeRow.uf || '',
              office_telefone: officeRow.telefone || '',
              office_email_comercial: officeRow.email_comercial || '',
              office_logradouro: officeRow.logradouro || '',
              office_numero: officeRow.numero || '',
              office_complemento: officeRow.complemento || '',
              office_bairro: officeRow.bairro || '',
              office_cep: officeRow.cep || '',
            }))
            const perms = await carregarPermissoesUsuario(supabase, user.id, data.office_id)
            const isOwner = (of as { owner_id?: string | null }).owner_id === user.id
            setCanEditOfficeLogo(
              !!(
                isOwner ||
                perms.isDono ||
                perms.context?.isDono ||
                can(perms.context, 'edit_office') ||
                perms.permissions?.edit_office
              ),
            )
          } else if (!cancelled) {
            setTipoAtuacao(extra.atuo_sem_sociedade ? 'autonomo' : 'escritorio')
            setCanEditOfficeLogo(false)
          }
        } else if (!cancelled) {
          setTipoAtuacao(extra.atuo_sem_sociedade ? 'autonomo' : 'escritorio')
          setCanEditOfficeLogo(false)
        }

        const identities = user.identities || []
        const g = identities.find((i) => i.provider === 'google') || null
        if (!cancelled) {
          setGoogleIdentity(g)
          setGoogleLinked(!!g)
          setHasPasswordProvider(identities.some((i) => i.provider === 'email'))
        }
      } catch (e) {
        console.error('[configuracoes] load:', e)
        if (!cancelled) {
          setLoadError('Erro ao carregar configurações. Tente de novo.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [loadTick])

  async function vincularGoogle() {
    setGoogleMsg('')
    setGoogleBusy(true)
    // Client ID/Secret: configurar no painel Supabase (Auth → Providers → Google) pelo admin.
    const { error } = await linkGoogleAccount(supabase)
    if (error) {
      setGoogleMsg(mensagemErroGoogleOAuth(error))
      setGoogleBusy(false)
    }
    // Sucesso: redireciona para o Google.
  }

  async function desvincularGoogle() {
    setGoogleMsg('')
    if (!googleIdentity) return
    if (!hasPasswordProvider) {
      setGoogleMsg('Não é possível desvincular o Google: esta é a única forma de acesso. Defina uma senha antes.')
      return
    }
    if (!confirm('Desvincular a conta Google? Você continuará entrando com email e senha.')) return
    setGoogleBusy(true)
    const { error } = await supabase.auth.unlinkIdentity(googleIdentity)
    if (error) {
      setGoogleMsg(error.message || 'Não foi possível desvincular o Google.')
      setGoogleBusy(false)
      return
    }
    setGoogleLinked(false)
    setGoogleIdentity(null)
    setGoogleMsg('Conta Google desvinculada.')
    setGoogleBusy(false)
  }

  function set(k: string, v: any) { setForm((f: any) => ({ ...f, [k]: v })) }

  async function salvar() {
    if (!me) return
    setSaving(true)
    const { id, email, role, created_at, ...updatable } = form
    // OABs são geridas em lawyer_oabs; mantém oab_* só se vieram do sync da principal.
    // Não sobrescreve colunas legadas de TRF/vara (não pedidas mais no cadastro).
    const payload = { ...(updatable as Record<string, unknown>) }
    delete payload.trfs_atuacao
    delete payload.trf_padrao
    delete payload.vara_padrao
    delete payload.office_logo_url
    delete payload.office_descricao_curta
    delete payload.office_cidade
    delete payload.office_uf
    delete payload.office_telefone
    delete payload.office_email_comercial
    delete payload.office_logradouro
    delete payload.office_numero
    delete payload.office_complemento
    delete payload.office_bairro
    delete payload.office_cep
    delete payload.sobre_slogan
    delete payload.sobre_texto
    delete payload.sobre_areas
    delete payload.sobre_exibir
    // Colunas fora da lista real de produção (evita 42703)
    delete payload.estilo_peticao
    const folhaRostoPosicao = normalizarPosicaoFolha(
      (form as { folha_rosto_posicao?: string }).folha_rosto_posicao ||
        POSICAO_FOLHA_PADRAO,
    )
    delete payload.folha_rosto_posicao
    delete payload.theme_preference
    delete payload.tutorial_passo
    delete payload.tutorial_minis
    delete payload.ia_aprender
    delete payload.ia_compartilhar_memoria_escritorio
    delete payload.atuo_sem_sociedade
    delete payload.docs_used
    delete payload.endereco_cep
    delete payload.endereco_logradouro
    delete payload.endereco_numero
    delete payload.endereco_complemento
    delete payload.endereco_bairro
    delete payload.endereco_cidade
    delete payload.endereco_uf
    await supabase.from('lawyers').update(asDbPatch<'lawyers'>(payload as Record<string, unknown>)).eq('id', me.id)
    patchLawyer({
      ...(payload as Record<string, unknown>),
      folha_rosto_posicao: folhaRostoPosicao,
    })
    void supabase
      .from('lawyers')
      .update(
        asDbPatch<'lawyers'>({ folha_rosto_posicao: folhaRostoPosicao }),
      )
      .eq('id', me.id)
    void refreshLawyer(true)

    const ehAutonomoSave =
      !lockedEquipe &&
      isTipoAutonomo({ tipo_atuacao: tipoAtuacao }, me?.atuo_sem_sociedade === true)
    if (me.office_id && (canEditOfficeLogo || (!lockedEquipe && ehAutonomoSave))) {
      const officePatch: Record<string, unknown> = {}
      if (!lockedEquipe) {
        officePatch.nome = String(form.office_name || '').trim() || undefined
        officePatch.descricao_curta =
          String(form.office_descricao_curta || '')
            .trim()
            .slice(0, 60) || null
      }
      // Com equipe: logo só via LogoDropField (offices) se tiver permissão.
      // Autônomo: logo fica em lawyers e é espelhada pelo upload — não gravar office_logo_url aqui.
      if (!ehAutonomoSave && canEditOfficeLogo && form.office_logo_url !== undefined) {
        officePatch.logo_url = form.office_logo_url || null
      }
      if (Object.keys(officePatch).length > 0) {
        const { error: officeErr } = await salvarEscritorioRpc(supabase, officePatch)
        if (officeErr) {
          showToast(officeErr)
          setSaving(false)
          return
        }
        // Eventos marple:office-updated / profile-updated já saem de salvarEscritorioRpc
      }
    }

    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  async function uploadFile(e: React.ChangeEvent<HTMLInputElement>, bucket: string, field: string) {
    const file = e.target.files?.[0]
    if (!file || !me) return
    setUploading(true)
    const ext = file.name.split('.').pop()
    const path = `${me.id}/${field}.${ext}`
    const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: true })
    if (error) { setUploading(false); showToast('Erro: ' + error.message); return }
    const { data: pub } = supabase.storage.from(bucket).getPublicUrl(path)
    const url = `${pub.publicUrl}?t=${Date.now()}`
    set(field, url)
    await supabase.from('lawyers').update({ [field]: url } as TablesUpdate<'lawyers'>).eq('id', me.id)
    setUploading(false)
  }

  async function trocarSenha() {
    setPwdMsg('')
    if (!me?.email) { setPwdMsg('E-mail da conta não encontrado.'); return }
    if (!currentPwd) { setPwdMsg('Digite sua senha atual.'); return }
    if (newPwd.length < 8) { setPwdMsg('A nova senha deve ter no mínimo 8 caracteres.'); return }
    if (newPwd !== confirmPwd) { setPwdMsg('As senhas novas não coincidem.'); return }
    // Valida a senha atual tentando reautenticar
    const { error: signErr } = await supabase.auth.signInWithPassword({ email: me.email, password: currentPwd })
    if (signErr) { setPwdMsg('Senha atual incorreta.'); return }
    const { error } = await supabase.auth.updateUser({ password: newPwd })
    if (error) { setPwdMsg('Erro: ' + error.message); return }
    setPwdMsg('Senha alterada com sucesso!')
    setCurrentPwd(''); setNewPwd(''); setConfirmPwd('')
  }

  async function excluirConta() {
    const confirmacao = prompt('Para confirmar a exclusão, digite "EXCLUIR MINHA CONTA":')
    if (confirmacao !== 'EXCLUIR MINHA CONTA') { showToast('Confirmação incorreta. Conta não excluída.'); return }
    if (!me) return
    await supabase.from('documents').delete().eq('lawyer_id', me.id)
    await supabase.from('clients').delete().eq('lawyer_id', me.id)
    await supabase.from('notifications').delete().eq('lawyer_id', me.id)
    await supabase.from('ia_conversations').delete().eq('lawyer_id', me.id)
    await supabase.from('lawyers').delete().eq('id', me.id)
    await supabase.auth.signOut()
    window.location.href = '/'
  }

  const tabs = [
    { id: 'pessoal', label: 'Meus dados', icon: User },
    { id: 'profissional', label: 'Profissional', icon: Briefcase },
    { id: 'escritorio', label: 'Escritório', icon: Building2 },
    { id: 'documentos', label: 'Documentos', icon: FileText },
    { id: 'ia', label: 'IA', icon: MarpleLogoIcon },
    { id: 'armazenamento', label: 'Armazenamento', icon: HardDrive },
    { id: 'privacidade', label: 'Privacidade e dados', icon: Shield },
    { id: 'modulos', label: 'Módulos', icon: LayoutGrid },
    { id: 'personalizacao', label: 'Personalização', icon: Settings },
    { id: 'assinatura', label: 'Assinatura Digital', icon: PenTool },
    { id: 'notificacoes', label: 'Notificações', icon: Bell },
    { id: 'plano', label: 'Plano', icon: CreditCard },
    { id: 'seguranca', label: 'Segurança', icon: Lock },
  ]

  const inputCls = "input-glass w-full px-4 text-sm"
  const labelCls = "block text-xs font-medium mb-1.5"

  const planoAtualId = (me?.plan || 'trial').toString().toLowerCase()
  const planoAtualNome = PLANO_NOMES[planoAtualId] || planoAtualId
  const docsUsed = me?.docs_trial_used || 0
  const docsLimit = me?.docs_limit || 5
  const docsPercent = docsLimit ? Math.min((docsUsed / docsLimit) * 100, 100) : 0
  // Autônomo: logo na aba Profissional (lawyers.logo_url). Com equipe: logo na aba Escritório.
  const ehAutonomo =
    !lockedEquipe &&
    isTipoAutonomo({ tipo_atuacao: tipoAtuacao }, me?.atuo_sem_sociedade === true)

  // Equipe → offices.logo_url; autônomo → lawyers.logo_url (fallback cruzado).
  const logoPreviewUrl =
    officeScope?.currentOffice?.logo_url ||
    form.office_logo_url ||
    form.logo_url ||
    me?.logo_url ||
    null
  const nomePreviewDoc =
    officeScope?.currentOffice?.nome ||
    form.office_name ||
    me?.office_name ||
    me?.name ||
    'Escritório'

  return (
    <PageContainer
      title={<PageTitle icon={Settings} accent="Configurações" className="min-w-0" />}
      subtitle="Gerencie seus dados e preferências"
      secondaryActions={[
        {
          id: 'tutorial',
          label: 'Rever tutorial',
          icon: <Compass size={15} />,
          onClick: () => pedirTutorialNovamente(),
        },
        {
          id: 'tutorial-chat',
          label: 'Rever tutorial do chat',
          icon: <MessageSquare size={15} />,
          onClick: () => {
            router.push('/ia')
            window.setTimeout(() => pedirTutorialChat(), 700)
          },
        },
      ]}
    >
      <LoadingGate
        loading={loading}
        error={loadError}
        isLight={isLight}
        onRetry={() => setLoadTick((n) => n + 1)}
      >

      <FadeUp index={0}>
        <div className="mb-6">
          <ConfiguracoesNavGrupos
            tabs={tabs}
            tab={tab}
            onTabChange={setTab}
            isLight={isLight}
          >
      <GlassCard intensity={0.3} style={{ padding: 28 }}>
        <TabTransition tabKey={tab}>
        {tab === 'pessoal' && me && (
          <MeusDadosTab
            me={me}
            form={form}
            set={set}
            setForm={setForm}
            supabase={supabase}
            isLight={isLight}
            highlightCampo={highlightCampo}
          />
        )}

        {tab === 'profissional' && (
          <div className="space-y-4">
            {me?.id && (
              <OabsERegioes
                lawyerId={me.id}
                isLight={isLight}
                labelCls={labelCls}
                inputCls={inputCls}
              />
            )}
            <div><label className={labelCls} style={{ color: '#bbb' }}>Especialidade</label>
              <input value={form.specialty || ''} onChange={e => set('specialty', e.target.value)} placeholder="Direito Previdenciário" className={inputCls} style={{ height: 48 }} spellCheck={true} /></div>
            <div>
              <label className={labelCls} style={{ color: '#bbb' }}>Estilo de formatação das petições</label>
              <div className="grid grid-cols-2 gap-3">
                {([
                  { id: 'moderno', titulo: 'Moderno', desc: 'Barras coloridas e quadros destacados' },
                  { id: 'classico', titulo: 'Clássico/Sóbrio', desc: 'Preto, negrito e sublinhado — padrão forense' },
                ] as const).map(op => {
                  const ativo = (form.estilo_peticao || 'moderno') === op.id
                  return (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => set('estilo_peticao', op.id)}
                      className="text-left px-4 py-3 rounded-xl transition-all"
                      style={{
                        background: ativo ? 'rgba(212,175,55,0.12)' : 'rgba(255,255,255,0.02)',
                        border: ativo ? '1px solid rgba(212,175,55,0.4)' : '1px solid rgba(255,255,255,0.08)',
                      }}
                    >
                      <div className="text-sm font-bold" style={{ color: ativo ? '#D4AF37' : (isLight ? '#1E1E1E' : '#ddd') }}>{op.titulo}</div>
                      <div className="text-[11px] mt-1" style={{ color: '#888' }}>{op.desc}</div>
                    </button>
                  )
                })}
              </div>
              <p className="text-xs mt-2" style={{ color: isLight ? '#5E5E5E' : '#666' }}>
                Padrão do escritório. Pode ser alterado na hora de gerar/exportar a petição.
              </p>
            </div>
              {/* TODO-INTEGRACAO: perfil público /advogado/[slug] — oculto até rota estável em produção */}
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: '#bbb' }}>Cor das barras nas petições</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={corPeticao} onChange={e => { setCorPeticao(e.target.value); set('cor_peticao', e.target.value) }}
                    className="w-12 h-10 rounded-lg cursor-pointer" style={{ border: '1px solid rgba(255,255,255,0.1)', background: 'transparent' }}/>
                  <div className="flex items-center gap-2 flex-wrap">
                    {['#1d4ed8', '#D4AF37', '#16a34a', '#dc2626', '#7c3aed', '#0891b2', '#000000'].map(cor => (
                      <button key={cor} onClick={() => { setCorPeticao(cor); set('cor_peticao', cor) }}
                        className="w-7 h-7 rounded-full transition-all hover:scale-110"
                        style={{ background: cor, border: corPeticao === cor ? '2px solid #fff' : '2px solid transparent' }}/>
                    ))}
                  </div>
                  <span className="text-xs text-gray-500">{corPeticao}</span>
                </div>
                <div className="mt-2 p-3 rounded-xl" style={{ background: corPeticao, opacity: 0.8 }}>
                  <span className="text-white text-xs font-bold">Prévia da barra de seção</span>
                </div>
                {(form.estilo_peticao || 'moderno') === 'classico' && (
                  <p className="text-xs mt-2" style={{ color: '#888' }}>
                    No estilo Clássico/Sóbrio a cor da barra não é usada (texto preto com negrito e sublinhado).
                  </p>
                )}
              </div>
            {ehAutonomo ? (
              <>
                <div className="flex items-center gap-2 mb-1 mt-2"><ImageIcon size={16} color="#D4AF37"/><span className="font-bold text-sm" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>Logo</span></div>
                <p className="text-xs mb-2" style={{ color: isLight ? '#5E5E5E' : '#666' }}>
                  Opcional. Aparece no topo das suas petições. Arraste, clique ou cole — salva sozinho.
                </p>
                {me?.id ? (
                  <LogoDropField
                    mode="lawyer"
                    supabase={supabase}
                    lawyerId={me.id}
                    mirrorOfficeId={me.office_id || null}
                    value={form.logo_url || null}
                    onChange={(url) => set('logo_url', url)}
                    isLight={isLight}
                  />
                ) : null}
              </>
            ) : null}
            <SaveBtn saving={saving} saved={saved} onClick={salvar}/>
          </div>
        )}

        {tab === 'escritorio' && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 mb-1"><ImageIcon size={16} color="#D4AF37"/><span className="font-bold text-sm" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>Banner (opcional)</span></div>
            <div className="flex items-center gap-5">
              <div className="w-40 h-16 rounded-2xl flex items-center justify-center overflow-hidden flex-shrink-0" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(212,175,55,0.2)' }}>
                {form.banner_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={form.banner_url} alt="Banner" style={{ width: '100%', height: '100%', objectFit: 'contain' }}/>
                ) : <ImageIcon size={22} color="#555"/>}
              </div>
              <div>
                <input ref={bannerRef} type="file" accept="image/*" onChange={e => uploadFile(e, 'logos', 'banner_url')} style={{ display: 'none' }}/>
                <button onClick={() => bannerRef.current?.click()} disabled={uploading} className="btn-gold flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm">
                  {uploading ? <><Loader2 size={15} className="animate-spin"/> Enviando...</> : <><Upload size={15}/> Enviar Banner</>}
                </button>
                <p className="text-[11px] mt-1.5" style={{ color: '#666' }}>Faixa larga acima do cabeçalho (timbre institucional).</p>
                {form.banner_url && (
                  <button
                    type="button"
                    onClick={async () => {
                      set('banner_url', null)
                      if (me) await supabase.from('lawyers').update({ banner_url: null }).eq('id', me.id)
                    }}
                    className="block mt-2 text-xs"
                    style={{ color: '#888' }}
                  >
                    Remover banner
                  </button>
                )}
              </div>
            </div>
            <div>
              <label className={labelCls} style={{ color: '#bbb' }}>Nome do Escritório</label>
              {lockedEquipe ? (
                <p className="text-xs mb-2" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
                  {textoFazParteDoEscritorio(nomeEscritorioEquipe || form.office_name)}
                </p>
              ) : null}
              <input
                value={form.office_name || ''}
                onChange={e => set('office_name', e.target.value)}
                placeholder="Silva & Associados"
                className={inputCls}
                style={{ height: 48 }}
                spellCheck={true}
                readOnly={lockedEquipe}
                disabled={lockedEquipe}
              />
            </div>
            {me?.office_id && (
              <>
                <div>
                  <label className={labelCls} style={{ color: '#bbb' }}>
                    Descrição curta do escritório
                  </label>
                  <input
                    value={form.office_descricao_curta || ''}
                    onChange={(e) => set('office_descricao_curta', e.target.value.slice(0, 60))}
                    maxLength={60}
                    placeholder="Ex.: Previdenciário · Lago da Pedra/MA"
                    className={inputCls}
                    style={{ height: 48 }}
                    readOnly={lockedEquipe}
                    disabled={lockedEquipe}
                  />
                  <p className="text-[11px] mt-1" style={{ color: '#666' }}>
                    Aparece no topo do menu · até 60 caracteres ·{' '}
                    {String(form.office_descricao_curta || '').length}/60
                  </p>
                </div>
                {!ehAutonomo ? (
                  <div>
                    <label className={labelCls} style={{ color: '#bbb' }}>Logo do escritório</label>
                    <p className="text-[11px] mb-2" style={{ color: '#666' }}>
                      Opcional. Prioridade no menu: logo do escritório → logo do advogado → Marple.
                      {!canEditOfficeLogo
                        ? ' Somente sócio fundador/admin pode alterar.'
                        : ''}
                    </p>
                    {canEditOfficeLogo && me?.office_id ? (
                      <LogoDropField
                        mode="office"
                        supabase={supabase}
                        officeId={me.office_id}
                        value={form.office_logo_url || null}
                        onChange={(url) => set('office_logo_url', url)}
                        autoPersist
                        isLight={isLight}
                      />
                    ) : form.office_logo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={form.office_logo_url}
                        alt="Logo escritório"
                        className="w-16 h-16 object-contain rounded-xl"
                      />
                    ) : (
                      <p className="text-xs" style={{ color: '#666' }}>Sem logo.</p>
                    )}
                  </div>
                ) : null}
                <p className="text-xs" style={{ color: isLight ? '#5E5E5E' : '#666' }}>
                  Dados completos também em{' '}
                  <Link href="/escritorio" style={{ color: '#D4AF37' }}>
                    Escritório
                  </Link>
                  {' '}e{' '}
                  <Link href="/institucional" style={{ color: '#D4AF37' }}>
                    Institucional
                  </Link>
                  .
                </p>
              </>
            )}
            <div><label className={labelCls} style={{ color: '#bbb' }}>URL do site do escritório</label>
              <input value={form.site_url || ''} onChange={e => set('site_url', e.target.value)} placeholder="https://www.seuescritorio.com.br" className={inputCls} style={{ height: 48 }} spellCheck={true} /></div>
            <div><label className={labelCls} style={{ color: '#bbb' }}>URL do LinkedIn</label>
              <input value={form.linkedin_url || ''} onChange={e => set('linkedin_url', e.target.value)} placeholder="https://www.linkedin.com/in/..." className={inputCls} style={{ height: 48 }} spellCheck={true} /></div>
            <p className="text-xs" style={{ color: isLight ? '#5E5E5E' : '#666' }}>
              Site e LinkedIn aparecem como destinos ao publicar artigos no Blog.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls} style={{ color: '#bbb' }}>Cidade (local da petição)</label>
                <input
                  value={form.cidade || ''}
                  onChange={e => set('cidade', e.target.value)}
                  placeholder="São Luís"
                  className={inputCls}
                  style={{ height: 48 }} spellCheck={true} />
              </div>
              <div>
                <label className={labelCls} style={{ color: '#bbb' }}>UF</label>
                <select
                  value={form.estado || form.oab_uf || ''}
                  onChange={e => set('estado', e.target.value)}
                  className={inputCls}
                  style={{ height: 48 }}
                >
                  <option value="" style={{ background: '#111' }}>Selecione</option>
                  {UFS.map(uf => (
                    <option key={uf} value={uf} style={{ background: '#111' }}>{uf}</option>
                  ))}
                </select>
              </div>
            </div>
            <p className="text-xs" style={{ color: isLight ? '#5E5E5E' : '#666' }}>
              Aparece na linha de local/data: {(form.cidade || '').trim()
                ? `${(form.cidade || '').trim()}/${form.estado || form.oab_uf || 'UF'}, …`
                : `[Cidade]/${form.estado || form.oab_uf || 'UF'}, … (cadastre a cidade acima)`}
            </p>
            <div>
              <label className={labelCls} style={{ color: '#bbb' }}>
                Endereço para citação do INSS
              </label>
              <textarea
                value={form.endereco_citacao_inss || ''}
                onChange={e => set('endereco_citacao_inss', e.target.value)}
                placeholder="Informe o endereço de citação da Procuradoria Federal Especializada junto ao INSS"
                className={inputCls}
                style={{ height: 88, resize: 'vertical', paddingTop: 12 }}
                spellCheck={true}
              />
              <p className="text-xs mt-1.5" style={{ color: isLight ? '#5E5E5E' : '#666' }}>
                Informe o endereço de citação da Procuradoria Federal Especializada junto ao INSS.
                Se vazio, a peça usa redação neutra (sem inventar endereço postal ou e-mail).
              </p>
            </div>
            <div className="pt-2 border-t" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
              <div className="flex items-center gap-2 mb-2">
                <Bell size={16} color="#D4AF37" />
                <span className="font-bold text-sm" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
                  Lembrete de contato
                </span>
              </div>
              <label className={labelCls} style={{ color: '#bbb' }}>
                Alertar após quantos dias sem contato?
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={form.dias_alerta_sem_contato ?? DIAS_ALERTA_SEM_CONTATO_PADRAO}
                onChange={(e) => {
                  const n = Number.parseInt(e.target.value, 10)
                  set(
                    'dias_alerta_sem_contato',
                    Number.isFinite(n) ? Math.min(365, Math.max(1, n)) : DIAS_ALERTA_SEM_CONTATO_PADRAO,
                  )
                }}
                className={inputCls}
                style={{ height: 48, maxWidth: 140 }}
              />
              <p className="text-xs mt-1.5" style={{ color: isLight ? '#5E5E5E' : '#666' }}>
                O sistema gera uma notificação diária quando um cliente ultrapassa esse limiar
                sem atualização de &quot;Último Contato&quot;. Padrão: {DIAS_ALERTA_SEM_CONTATO_PADRAO} dias.
                Não reenvia o mesmo alerta em menos de 7 dias.
              </p>
            </div>
            {me?.id ? (
              <SobreEscritorioSection
                isLight={isLight}
                canEdit={ehAutonomo ? true : canEditOfficeLogo}
                modo={ehAutonomo ? 'lawyer' : 'office'}
                lawyerId={me.id}
                officeId={me.office_id || null}
                contato={
                  ehAutonomo
                    ? {
                        nome: String(form.name || me.name || 'Advogado'),
                        logoUrl: form.logo_url || me.logo_url || null,
                        telefone: form.whatsapp || form.phone || me.whatsapp || me.phone || null,
                        email: form.email || me.email || null,
                        endereco: formatarEnderecoSobre({
                          logradouro: form.endereco_logradouro as string | null,
                          numero: form.endereco_numero as string | null,
                          complemento: form.endereco_complemento as string | null,
                          bairro: form.endereco_bairro as string | null,
                          cidade:
                            (form.endereco_cidade as string | null) ||
                            form.cidade ||
                            me.cidade,
                          uf:
                            (form.endereco_uf as string | null) ||
                            form.estado ||
                            me.estado,
                          cep: (form.endereco_cep as string | null) || form.cep || me.cep,
                          endereco: form.endereco || me.endereco,
                        }),
                      }
                    : contatoPreviewDeOffice({
                        nome: form.office_name || me.office_name,
                        logo_url: form.office_logo_url || null,
                        telefone: (form.office_telefone as string) || null,
                        email_comercial: (form.office_email_comercial as string) || null,
                        logradouro: (form.office_logradouro as string) || null,
                        numero: (form.office_numero as string) || null,
                        complemento: (form.office_complemento as string) || null,
                        bairro: (form.office_bairro as string) || null,
                        cidade: form.office_cidade || null,
                        uf: form.office_uf || null,
                        cep: (form.office_cep as string) || null,
                      })
                }
                labelCls={labelCls}
                inputCls={inputCls}
              />
            ) : null}
            <SaveBtn saving={saving} saved={saved} onClick={salvar}/>
          </div>
        )}

        {tab === 'modulos' && me && (
          <ModulosEscritorio me={me} isLight={isLight} />
        )}

        {tab === 'personalizacao' && (
          <FadeUp>
            <GlassCard>
              <p className="text-sm mb-4" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
                Funções e documentos padrão do escritório — interruptores finos (além dos módulos).
              </p>
              <Link
                href="/configuracoes/personalizacao"
                className="btn-gold inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold"
              >
                Abrir personalização
              </Link>
            </GlassCard>
          </FadeUp>
        )}

        {tab === 'assinatura' && (
          <div className="space-y-5">
            <p className="text-sm" style={{ color: isLight ? '#5E5E5E' : undefined }}>
              A imagem da sua assinatura aparecerá nas petições geradas, no espaço entre a data e o traço de assinatura.
            </p>
            <p className="text-xs" style={{ color: isLight ? '#5E5E5E' : '#999' }}>
              PNG, JPG ou PDF · até 5 MB. Fundo branco removido automaticamente; bordas vazias cortadas.
              A imagem é ajustada a no máximo 2,2 cm de altura, sem distorcer. Arraste, clique, cole ou desenhe.
            </p>
            {me?.id ? (
              <AssinaturaDropField
                supabase={supabase}
                lawyerId={me.id}
                signatureUrl={form.signature_url}
                previewUrl={assinaturaPreview}
                isLight={isLight}
                onChange={(path, preview) => {
                  set('signature_url', path)
                  setAssinaturaPreview(preview)
                }}
              />
            ) : null}
          </div>
        )}

        {tab === 'documentos' && (
          <div className="space-y-5">
            <GestaoModelosPreenchimento isLight={isLight} />
            <div>
              <div className="flex items-center gap-2 mb-1">
                <FileText size={16} color="#D4AF37" />
                <span className="font-bold text-sm" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
                  Folha de rosto padrão
                </span>
              </div>
              <p className="text-xs mb-3" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
                Capa: primeira página da petição, sem numeração. Separada: arquivo próprio ao baixar.
              </p>
              <CampoPosicaoFolhaRosto
                value={
                  (form as { folha_rosto_posicao?: string }).folha_rosto_posicao ||
                  POSICAO_FOLHA_PADRAO
                }
                onChange={(posicao) => set('folha_rosto_posicao', posicao)}
              />
            </div>

            <div>
              <div className="flex items-center gap-2 mb-1">
                <FileText size={16} color="#D4AF37" />
                <span className="font-bold text-sm" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
                  Posição da logo nos documentos
                </span>
              </div>
              <p className="text-xs mb-3" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
                Define se a logo aparece à esquerda ou centralizada no cabeçalho de petições,
                contratos, procurações e modelos (PDF e Word). Sem logo cadastrada, o documento
                segue normal — sem espaço vazio.
              </p>
              <p className="text-[10px] mb-3" style={{ color: '#666' }}>
                {/* TODO(schema): persistir em coluna dedicada quando existir; hoje usa localStorage. */}
                Preferência salva neste navegador.
              </p>
              <div className="grid grid-cols-2 gap-3">
                {([
                  { id: 'left' as const, titulo: 'À esquerda', desc: 'Logo à esquerda, dados à direita' },
                  { id: 'center' as const, titulo: 'Centralizada', desc: 'Logo e dados centralizados' },
                ]).map((op) => {
                  const ativo = logoAlign === op.id
                  return (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => salvarLogoAlign(op.id)}
                      className="text-left px-4 py-3 rounded-xl transition-all"
                      style={{
                        background: ativo ? 'rgba(212,175,55,0.12)' : 'rgba(255,255,255,0.02)',
                        border: ativo ? '1px solid rgba(212,175,55,0.4)' : '1px solid rgba(255,255,255,0.08)',
                      }}
                    >
                      <div className="text-sm font-bold" style={{ color: ativo ? '#D4AF37' : (isLight ? '#1E1E1E' : '#ddd') }}>
                        {op.titulo}
                      </div>
                      <div className="text-[11px] mt-1" style={{ color: '#888' }}>{op.desc}</div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label className={labelCls} style={{ color: '#bbb' }}>Prévia no documento</label>
              <div
                className="rounded-xl p-4"
                style={{
                  background: '#fff',
                  border: '1px solid rgba(0,0,0,0.08)',
                  color: '#1a1a1a',
                  fontFamily: "'Times New Roman', Times, serif",
                }}
              >
                <div
                  className="pb-3 mb-2"
                  style={{
                    borderBottom: '2px solid #0A2540',
                    display: 'flex',
                    flexDirection: logoAlign === 'center' ? 'column' : 'row',
                    alignItems: logoAlign === 'center' ? 'center' : 'center',
                    justifyContent: logoAlign === 'center' ? 'center' : 'space-between',
                    gap: 10,
                    textAlign: logoAlign === 'center' ? 'center' : undefined,
                  }}
                >
                  {logoPreviewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={String(logoPreviewUrl)}
                      alt="Logo"
                      style={{
                        maxHeight: LOGO_MAX_H_PX,
                        maxWidth: 180,
                        width: 'auto',
                        height: 'auto',
                        objectFit: 'contain',
                        display: 'block',
                      }}
                    />
                  ) : null}
                  <div style={{ textAlign: logoAlign === 'center' ? 'center' : 'right', flex: logoAlign === 'center' ? undefined : 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, textTransform: 'uppercase', color: '#0A2540' }}>
                      {String(nomePreviewDoc)}
                    </div>
                    <div style={{ fontSize: 10, color: '#555', marginTop: 2 }}>Cabeçalho do documento</div>
                  </div>
                </div>
                <p style={{ fontSize: 11, color: '#666', margin: 0 }}>
                  {logoPreviewUrl
                    ? 'Assim a logo aparece no topo ao gerar PDF/DOCX.'
                    : 'Cadastre a logo em Profissional (autônomo) ou Escritório (equipe) para ver a prévia.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {tab === 'ia' && <MemoriaIaTab isLight={isLight} />}

        {tab === 'armazenamento' && <ArmazenamentoTab isLight={isLight} />}

        {tab === 'privacidade' && <PrivacidadeDadosTab isLight={isLight} />}

        {tab === 'notificacoes' && (
          <div className="space-y-5">
            <NotifPrefsPanel isLight={isLight} />
            <div>
              <h3 className="font-bold text-sm mb-1" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
                Lembretes de ativação
              </h3>
              <p className="text-xs mb-4" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
                E-mails ocasionais para ajudar a completar o cadastro, gerar a primeira petição ou
                avisar sobre o fim do trial. E-mails de conta e segurança não são afetados.
              </p>
              <label
                className="flex items-start gap-3 p-4 rounded-xl cursor-pointer"
                style={{
                  background: isLight ? '#fff' : 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(212,175,55,0.25)',
                }}
              >
                <input
                  type="checkbox"
                  checked={form.receber_lembretes !== false}
                  onChange={(e) => set('receber_lembretes', e.target.checked)}
                  style={{ marginTop: 3, accentColor: '#D4AF37' }}
                />
                <span>
                  <span className="block text-sm font-medium" style={{ color: isLight ? '#1E1E1E' : '#eee' }}>
                    Receber lembretes por e-mail
                  </span>
                  <span className="block text-xs mt-1" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
                    Você também pode descadastrar pelo link no rodapé de qualquer lembrete (LGPD).
                  </span>
                </span>
              </label>
            </div>
            <SaveBtn saving={saving} saved={saved} onClick={salvar} />
          </div>
        )}

        {tab === 'plano' && (
          <div className="space-y-5">
            <div className="flex items-start gap-2">
              <CreditCard size={16} color="#D4AF37" className="mt-0.5 flex-shrink-0"/>
              <div>
                <p className="font-bold text-sm" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>Resumo do Plano</p>
                <p className="text-xs mt-1" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
                  Para comparar planos, alterar forma de pagamento ou ver o histórico de faturas, acesse a página de Assinatura.
                </p>
              </div>
            </div>

            <div className="p-5 rounded-2xl" style={{ background: isLight ? '#FAFAFA' : 'rgba(255,255,255,0.02)', border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.15)' }}>
              <div className="mb-1">
                <span className="text-xs font-bold tracking-wide" style={{ color: '#D4AF37' }}>PLANO ATUAL</span>
              </div>
              <div className="text-xl font-black mb-4" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
                {planoAtualNome}
              </div>

              <div className="flex justify-between text-xs mb-1.5">
                <span style={{ color: isLight ? '#6B7280' : '#888' }}>Petições utilizadas</span>
                <span className="font-bold" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>{docsUsed}/{docsLimit} petições</span>
              </div>
              <div className="w-full h-2 rounded-full mb-4" style={{ background: isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)' }}>
                <div className="h-full rounded-full" style={{ width: `${docsPercent}%`, background: 'linear-gradient(90deg, #D4AF37, #F0D060)' }}/>
              </div>

              <Link href="/assinatura" className="btn-gold flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm w-full">
                <CreditCard size={15}/> Gerenciar Plano
              </Link>
            </div>
          </div>
        )}

        {tab === 'seguranca' && (
          <div className="space-y-4">
            <div><label className={labelCls} style={{ color: '#bbb' }}>Senha atual</label>
              <input type="password" value={currentPwd} onChange={e => setCurrentPwd(e.target.value)} placeholder="Sua senha atual" className={inputCls} style={{ height: 48 }}/></div>
            <div><label className={labelCls} style={{ color: '#bbb' }}>Nova senha</label>
              <input type="password" value={newPwd} onChange={e => setNewPwd(e.target.value)} placeholder="Mínimo 8 caracteres" className={inputCls} style={{ height: 48 }}/></div>
            <div><label className={labelCls} style={{ color: '#bbb' }}>Confirmar nova senha</label>
              <input type="password" value={confirmPwd} onChange={e => setConfirmPwd(e.target.value)} placeholder="Repita a nova senha" className={inputCls} style={{ height: 48 }}/></div>
            {pwdMsg && <p className="text-sm" style={{ color: pwdMsg.includes('sucesso') ? '#22C55E' : '#EF4444' }}>{pwdMsg}</p>}
            <button onClick={trocarSenha} className="btn-gold flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm">
              <Lock size={15}/> Alterar Senha
            </button>

            {/*
              Conta Google: o Client ID e o Client Secret NÃO ficam no código.
              O administrador configura em Supabase → Authentication → Providers → Google
              (credenciais criadas no Google Cloud Console → OAuth 2.0 Client ID).
            */}
            <div className="mt-8 pt-6" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
              <div className="flex items-center gap-2 mb-2">
                <GoogleIcon size={18} />
                <h4 className="font-bold text-sm" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
                  Conta Google
                </h4>
              </div>
              <p className="text-xs mb-3 leading-relaxed" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
                Vincule sua conta Google para entrar sem senha.
              </p>
              {googleLinked ? (
                <button
                  type="button"
                  onClick={desvincularGoogle}
                  disabled={googleBusy}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-all"
                  style={{
                    border: '1px solid rgba(255,255,255,0.12)',
                    color: isLight ? '#1E1E1E' : '#eee',
                    background: isLight ? '#fff' : 'rgba(255,255,255,0.03)',
                  }}
                >
                  {googleBusy ? <Loader2 size={15} className="animate-spin" /> : <Unlink size={15} />}
                  Desvincular Google
                </button>
              ) : (
                <button
                  type="button"
                  onClick={vincularGoogle}
                  disabled={googleBusy}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-all"
                  style={{
                    border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.12)',
                    color: isLight ? '#1E1E1E' : '#eee',
                    background: isLight ? '#fff' : 'rgba(255,255,255,0.03)',
                  }}
                >
                  {googleBusy ? <Loader2 size={15} className="animate-spin" /> : <Link2 size={15} />}
                  Vincular conta Google
                </button>
              )}
              {googleMsg && (
                <p
                  className="text-sm mt-3"
                  style={{ color: googleMsg.includes('desvinculada') ? '#22C55E' : '#EF4444' }}
                >
                  {googleMsg}
                </p>
              )}
            </div>

            <div className="mt-8 pt-6" style={{ borderTop: '1px solid rgba(239,68,68,0.2)' }}>
              <h4 className="font-bold mb-2" style={{ color: '#EF4444' }}>Zona de Perigo</h4>
              <p className="text-xs text-gray-500 mb-3">A exclusão da conta é permanente e irreversível. Todos os seus dados, documentos e clientes serão apagados.</p>
              <button onClick={excluirConta} className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all hover:bg-red-500/20"
                style={{ border: '1px solid rgba(239,68,68,0.4)', color: '#EF4444' }}>
                🗑 Excluir Minha Conta Permanentemente
              </button>
            </div>
          </div>
        )}
        </TabTransition>
      </GlassCard>
          </ConfiguracoesNavGrupos>
        </div>
      </FadeUp>
      </LoadingGate>
    </PageContainer>
  )
}

function SaveBtn({ saving, saved, onClick }: { saving: boolean; saved: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} disabled={saving} className="btn-gold flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm mt-2">
      {saving ? <><Loader2 size={15} className="animate-spin"/> Salvando...</> : saved ? <><Check size={15}/> Salvo!</> : 'Salvar Alterações'}
    </button>
  )
}