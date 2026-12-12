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
  mascaraCNPJ,
  type TipoAtuacao,
} from '@/lib/escritorio'
import { mascaraCEP } from '@/lib/formatar-endereco'
import { aplicarTipoAtuacao } from '@/lib/tipo-atuacao'
import { avaliarSituacaoEquipe } from '@/lib/equipe'
import { OFFICE_STORAGE_KEY } from '@/lib/office-scope'
import { showToast } from '@/lib/ui/toast'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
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
  const [isLight, setIsLight] = useState(false)
  const [choice, setChoice] = useState<TipoAtuacao | null>(null)
  const [form, setForm] = useState<EscritorioFormState>(emptyForm)
  const [error, setError] = useState<string | null>(null)
  const [meId, setMeId] = useState<string | null>(null)
  const [meName, setMeName] = useState('')
  const [officeId, setOfficeId] = useState<string | null>(null)
  const [lockedEquipe, setLockedEquipe] = useState(false)
  const [nomeEscritorioEquipe, setNomeEscritorioEquipe] = useState<string | null>(null)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const irParaApp = useCallback(() => {
    router.replace('/dashboard')
  }, [router])

  const irParaEquipe = useCallback(() => {
    router.replace('/equipe')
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

      // onboarding_done só ao concluir/pular (ver concluir) — 1 gravação, não no load.

      const situacao = await avaliarSituacaoEquipe(supabase, user.id)

      let oid = (me.office_id as string | null) || situacao.officeId || null
      let office: Record<string, unknown> | null = null

      // Já faz parte de equipe: mostra Escritório travado (não troca tipo).
      if (situacao.fazParteDeEquipe) {
        if (oid) {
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
        setLockedEquipe(true)
        setNomeEscritorioEquipe(
          situacao.nomeEscritorio ||
            (office ? String(office.nome || '').trim() : null) ||
            null,
        )
        setChoice('escritorio')
        if (office) {
          setForm({
            nome: String(office.nome || ''),
            cnpj: office.cnpj ? mascaraCNPJ(String(office.cnpj)) : '',
            oab_sociedade: String(office.oab_sociedade || ''),
            logo_url: '',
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
        }
        try {
          if (oid) localStorage.setItem(OFFICE_STORAGE_KEY, oid)
        } catch {
          /* ignore */
        }
        setLoading(false)
        return
      }

      if (oid) {
        const { data: of } = await supabase
          .from('offices')
          .select('*')
          .eq('id', oid)
          .maybeSingle()
        office = (of as Record<string, unknown>) || null
        if (office && office.owner_id !== user.id) {
          await supabase
            .from('lawyers')
            .update({ onboarding_done: true })
            .eq('id', user.id)
          irParaApp()
          return
        }
        // Já concluiu (true) ou escritório legado sem a coluna → não força de novo.
        if (office && office.onboarding_escritorio_concluido !== false) {
          await supabase
            .from('lawyers')
            .update({ onboarding_done: true })
            .eq('id', user.id)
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
          logo_url: '',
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

  async function marcarOnboardingDone(lawyerId: string) {
    await supabase
      .from('lawyers')
      .update({ onboarding_done: true })
      .eq('id', lawyerId)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('marple:profile-updated'))
    }
  }

  async function concluir(tipo: TipoAtuacao, preencherDepois: boolean) {
    if (lockedEquipe) {
      // Já vinculado à equipe: só marca onboarding concluído (sem trocar tipo).
      if (officeId && meId) {
        setSaving(true)
        await aplicarTipoAtuacao(supabase, {
          officeId,
          lawyerId: meId,
          tipo: 'escritorio',
          onboardingConcluido: true,
          officePatch: nomeEscritorioEquipe
            ? { nome: nomeEscritorioEquipe }
            : undefined,
        })
        await marcarOnboardingDone(meId)
        setSaving(false)
      }
      irParaApp()
      return
    }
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
            // Escritório autônomo: timbre = nome do advogado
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

    if (!err) {
      await marcarOnboardingDone(meId)
    }

    setSaving(false)
    if (err) {
      setError(err)
      return
    }

    if (tipo === 'autonomo') {
      showToast('Escritório autônomo criado com o seu nome.', 'ok')
      irParaApp()
      return
    }

    showToast(
      preencherDepois
        ? 'Você pode completar o escritório em Institucional e convidar a equipe.'
        : 'Escritório salvo. Convide sua equipe (disponível a partir do plano Pequeno).',
      'ok',
    )
    // Libera convites: Minha Equipe já aplica o gate de plano (upgrade no Autônomo).
    irParaEquipe()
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
      saving={saving}
      error={error}
      lockedEquipe={lockedEquipe}
      nomeEscritorioEquipe={nomeEscritorioEquipe}
      onContinuar={() => {
        if (lockedEquipe) {
          void concluir('escritorio', true)
          return
        }
        if (!choice) return
        void concluir(choice, false)
      }}
      onPreencherDepois={() => void concluir('escritorio', true)}
    />
  )
}
