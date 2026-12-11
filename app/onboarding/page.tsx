'use client'

/**
 * Etapa pós-cadastro: "Como você atua?"
 * Convidados de escritório pulam esta tela.
 */

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { Loader2 } from 'lucide-react'
import {
  OnboardingTipoAtuacao,
} from '@/components/onboarding/OnboardingTipoAtuacao'
import type { EscritorioFormState } from '@/components/institucional/EscritorioForm'
import { criarEscritorioParaDono } from '@/lib/criar-escritorio'
import {
  cnpjSomenteDigitos,
  logoEscritorioUsuario,
  mascaraCNPJ,
  type TipoAtuacao,
} from '@/lib/escritorio'
import { mascaraCEP } from '@/lib/formatar-endereco'
import { aplicarTipoAtuacao } from '@/lib/tipo-atuacao'
import { OFFICE_STORAGE_KEY } from '@/lib/office-scope'
import { showToast } from '@/lib/ui/toast'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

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

export default function OnboardingPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [isLight, setIsLight] = useState(false)
  const [choice, setChoice] = useState<TipoAtuacao | null>(null)
  const [form, setForm] = useState<EscritorioFormState>(emptyForm)
  const [error, setError] = useState<string | null>(null)
  const [meId, setMeId] = useState<string | null>(null)
  const [meName, setMeName] = useState('')
  const [officeId, setOfficeId] = useState<string | null>(null)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const irParaApp = useCallback(() => {
    router.replace('/ia')
  }, [router])

  useEffect(() => {
    async function run() {
      const params = new URLSearchParams(window.location.search)
      const inviteToken = (params.get('invite') || params.get('convite') || '').trim()
      if (inviteToken) {
        router.replace(`/convite/${encodeURIComponent(inviteToken)}`)
        return
      }

      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        router.replace('/login')
        return
      }

      const { data: me } = await supabase
        .from('lawyers')
        .select('*')
        .eq('id', user.id)
        .maybeSingle()

      if (!me) {
        router.replace('/login')
        return
      }

      await supabase.from('lawyers').update({ onboarding_done: true }).eq('id', user.id)

      // Convidado: membership em escritório de outro dono → pula etapa
      const { data: mems } = await supabase
        .from('office_members')
        .select('office_id, role')
        .eq('lawyer_id', user.id)

      const memList = mems || []
      const souDonoEmAlgum = memList.some((m) => m.role === 'dono')
      // Convidado: só memberships como membro (não dono) em escritório de terceiros
      if (memList.length > 0 && !souDonoEmAlgum && me.office_id) {
        const { data: of } = await supabase
          .from('offices')
          .select('owner_id')
          .eq('id', me.office_id)
          .maybeSingle()
        if (of && of.owner_id !== user.id) {
          irParaApp()
          return
        }
      }

      let oid = (me.office_id as string | null) || null
      let office: Record<string, unknown> | null = null

      if (oid) {
        const { data: of } = await supabase
          .from('offices')
          .select('*')
          .eq('id', oid)
          .maybeSingle()
        office = (of as Record<string, unknown>) || null
        if (office && office.owner_id !== user.id) {
          irParaApp()
          return
        }
        // Já concluiu (true) ou escritório legado sem a coluna → não força de novo.
        if (office && office.onboarding_escritorio_concluido !== false) {
          irParaApp()
          return
        }
      }

      if (!oid || !office) {
        const { officeId: created, error: createErr } = await criarEscritorioParaDono(
          supabase,
          {
            id: user.id,
            name: me.name,
            email: me.email || user.email,
            phone: me.phone || me.whatsapp,
            whatsapp: me.whatsapp || me.phone,
            cidade: me.cidade,
            estado: me.estado,
            cep: me.cep,
            logo_url: me.logo_url,
            endereco: me.endereco,
          },
          {
            tipo_atuacao: 'autonomo',
            onboarding_escritorio_concluido: false,
          },
        )
        if (createErr || !created) {
          setError(createErr || 'Não foi possível preparar o cadastro.')
          setLoading(false)
          return
        }
        oid = created
        const { data: of } = await supabase
          .from('offices')
          .select('*')
          .eq('id', oid)
          .maybeSingle()
        office = (of as Record<string, unknown>) || null
      }

      setMeId(user.id)
      setMeName(String(me.name || '').trim())
      setOfficeId(oid)
      try {
        if (oid) localStorage.setItem(OFFICE_STORAGE_KEY, oid)
      } catch {
        /* ignore */
      }

      if (office) {
        setForm({
          nome: String(office.nome || ''),
          cnpj: office.cnpj ? mascaraCNPJ(String(office.cnpj)) : '',
          oab_sociedade: String(office.oab_sociedade || ''),
          logo_url: logoEscritorioUsuario(String(office.logo_url || '')),
          cep: office.cep ? mascaraCEP(String(office.cep)) : '',
          logradouro: String(office.logradouro || ''),
          numero: String(office.numero || ''),
          complemento: String(office.complemento || ''),
          bairro: String(office.bairro || ''),
          cidade: String(office.cidade || me.cidade || ''),
          uf: String(office.uf || me.estado || 'SP').toUpperCase(),
          email_intimacao: String(office.email_intimacao || me.email || user.email || ''),
          email_comercial: String(office.email_comercial || office.email_intimacao || ''),
          telefone: String(office.telefone || me.whatsapp || me.phone || ''),
        })
        if (office.tipo_atuacao === 'escritorio' || office.tipo_atuacao === 'autonomo') {
          setChoice(office.tipo_atuacao as TipoAtuacao)
        }
      }

      setLoading(false)
    }

    void run()
  }, [router, irParaApp])

  function setField<K extends keyof EscritorioFormState>(k: K, v: EscritorioFormState[K]) {
    setForm((f) => ({ ...f, [k]: v }))
  }

  async function uploadLogo(file: File) {
    if (!officeId || !meId) return
    if (!file.type.startsWith('image/')) {
      showToast('Envie uma imagem (PNG, JPG, WebP…).', 'erro')
      return
    }
    setUploading(true)
    const ext = file.name.split('.').pop() || 'png'
    const path = `${meId}/office-logo.${ext}`
    const { error: upErr } = await supabase.storage
      .from('logos')
      .upload(path, file, { upsert: true })
    if (upErr) {
      setUploading(false)
      showToast('Erro no upload: ' + upErr.message, 'erro')
      return
    }
    const { data: pub } = supabase.storage.from('logos').getPublicUrl(path)
    const url = `${pub.publicUrl}?t=${Date.now()}`
    setField('logo_url', url)
    await supabase.from('offices').update({ logo_url: url }).eq('id', officeId)
    setUploading(false)
  }

  async function concluir(tipo: TipoAtuacao, preencherDepois: boolean) {
    if (!officeId || !meId) return
    if (tipo === 'escritorio' && !preencherDepois && !form.nome.trim()) {
      setError('Informe o nome do escritório.')
      return
    }
    const cnpjDigits = cnpjSomenteDigitos(form.cnpj)
    if (tipo === 'escritorio' && !preencherDepois && cnpjDigits.length > 0 && cnpjDigits.length !== 14) {
      setError('CNPJ incompleto.')
      return
    }

    setSaving(true)
    setError(null)

    const officePatch: Record<string, unknown> =
      tipo === 'escritorio'
        ? {
            nome: form.nome.trim() || meName || 'Escritório',
            cnpj: cnpjDigits || null,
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
            email_comercial:
              (form.email_comercial || form.email_intimacao).trim() || null,
            telefone: form.telefone.trim() || null,
          }
        : {
            nome: meName || 'Advogado',
            email_intimacao: form.email_intimacao.trim() || null,
            telefone: form.telefone.trim() || null,
          }

    const { error: err } = await aplicarTipoAtuacao(supabase, {
      officeId,
      lawyerId: meId,
      tipo,
      onboardingConcluido: true,
      officePatch,
      nomeAdvogado: meName,
    })

    setSaving(false)
    if (err) {
      setError(err)
      return
    }

    showToast(
      tipo === 'autonomo'
        ? 'Cadastro como autônomo concluído.'
        : preencherDepois
          ? 'Você pode completar o escritório em Institucional.'
          : 'Escritório salvo.',
      'ok',
    )
    irParaApp()
  }

  if (loading) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center gap-3"
        style={{ background: isLight ? '#F7F5F0' : '#000' }}
      >
        <Loader2 size={28} className="animate-spin" color="#D4AF37" />
        <p className="text-sm" style={{ color: '#888' }}>
          Preparando cadastro…
        </p>
      </div>
    )
  }

  return (
    <OnboardingTipoAtuacao
      isLight={isLight}
      choice={choice}
      onChoice={setChoice}
      form={form}
      setForm={setForm}
      setField={setField}
      uploading={uploading}
      onUploadLogo={(f) => void uploadLogo(f)}
      saving={saving}
      error={error}
      onContinuar={() => {
        if (!choice) return
        void concluir(choice, false)
      }}
      onPreencherDepois={() => void concluir('escritorio', true)}
    />
  )
}
