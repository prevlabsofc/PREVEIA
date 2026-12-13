'use client'

/**
 * Escolha Autônomo ou Escritório. O clique cria/atualiza o escritório
 * (nome padrão) e cai em /dashboard. Sem etapas extras de dados.
 * Convidado de equipe não vê esta tela.
 */

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { Loader2 } from 'lucide-react'
import { OnboardingTipoAtuacao } from '@/components/onboarding/OnboardingTipoAtuacao'
import { criarEscritorioParaDono } from '@/lib/criar-escritorio'
import {
  marcarAtuacaoEscolhidaNestaSessao,
  nomePadraoEscritorio,
  type TipoAtuacao,
} from '@/lib/escritorio'
import { aplicarTipoAtuacao } from '@/lib/tipo-atuacao'
import { avaliarSituacaoEquipe } from '@/lib/equipe'
import { OFFICE_STORAGE_KEY } from '@/lib/office-scope'
import { showToast } from '@/lib/ui/toast'
import { TERMOS_VERSAO_ATUAL } from '@/lib/lgpd/constantes'
import { precisaReaceitarTermos } from '@/lib/lgpd/termos-cliente'
import { emitOfficeUpdated, emitProfileUpdated } from '@/lib/perfil/profile-events'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type Seed = {
  id: string
  name: string
  email: string | null
  phone: string | null
  whatsapp: string | null
  cidade: string | null
  estado: string | null
  cep: string | null
  logo_url: string | null
  endereco: string | null
}

export default function OnboardingPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [isLight, setIsLight] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [seed, setSeed] = useState<Seed | null>(null)
  const [officeId, setOfficeId] = useState<string | null>(null)
  const [precisaTermos, setPrecisaTermos] = useState(false)
  const [aceitouTermos, setAceitouTermos] = useState(false)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const irParaApp = useCallback(() => {
    marcarAtuacaoEscolhidaNestaSessao()
    router.replace('/dashboard')
  }, [router])

  useEffect(() => {
    let cancelled = false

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

      const situacao = await avaliarSituacaoEquipe(supabase, user.id)
      if (situacao.fazParteDeEquipe) {
        await supabase.from('lawyers').update({ onboarding_done: true }).eq('id', user.id)
        emitProfileUpdated()
        if (!cancelled) irParaApp()
        return
      }

      let oid = (me.office_id as string | null) || situacao.officeId || null
      let office: Record<string, unknown> | null = null
      if (oid) {
        const { data: of } = await supabase.from('offices').select('*').eq('id', oid).maybeSingle()
        office = (of as Record<string, unknown>) || null
      }

      if (office && office.owner_id !== user.id) {
        await supabase.from('lawyers').update({ onboarding_done: true }).eq('id', user.id)
        emitProfileUpdated()
        if (!cancelled) irParaApp()
        return
      }

      if (office && office.onboarding_escritorio_concluido !== false) {
        await supabase.from('lawyers').update({ onboarding_done: true }).eq('id', user.id)
        emitProfileUpdated()
        if (!cancelled) irParaApp()
        return
      }

      const versaoAceita =
        typeof me.termos_versao === 'string' ? me.termos_versao : null
      if (cancelled) return
      setPrecisaTermos(precisaReaceitarTermos(versaoAceita, TERMOS_VERSAO_ATUAL))
      setSeed({
        id: user.id,
        name: String(me.name || '').trim(),
        email: (me.email as string | null) || user.email || null,
        phone: (me.phone as string | null) || (me.whatsapp as string | null) || null,
        whatsapp: (me.whatsapp as string | null) || (me.phone as string | null) || null,
        cidade: (me.cidade as string | null) || null,
        estado: (me.estado as string | null) || null,
        cep: (me.cep as string | null) || null,
        logo_url: (me.logo_url as string | null) || null,
        endereco: (me.endereco as string | null) || null,
      })
      setOfficeId(oid)
      if (oid) {
        try {
          localStorage.setItem(OFFICE_STORAGE_KEY, oid)
        } catch {
          /* ignore */
        }
      }
      setLoading(false)
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [router, irParaApp])

  async function registrarTermosSePreciso(): Promise<boolean> {
    if (!precisaTermos) return true
    if (!aceitouTermos) {
      setError('Marque que você leu e aceita os Termos e a Política de Privacidade.')
      return false
    }
    const res = await fetch('/api/lgpd/aceite-termos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ versao: TERMOS_VERSAO_ATUAL }),
    })
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean
      error?: string
      migrationPendente?: boolean
    }
    if (json.migrationPendente) return true
    if (!res.ok || json.ok === false) {
      setError(json.error || 'Não foi possível registrar o aceite dos Termos.')
      return false
    }
    return true
  }

  async function escolher(tipo: TipoAtuacao) {
    if (!seed || saving) return
    setSaving(true)
    setError(null)

    try {
      const termosOk = await registrarTermosSePreciso()
      if (!termosOk) return

      // Autônomo: timbre = nome da pessoa. Escritório: nome editável depois.
      const nome =
        tipo === 'autonomo'
          ? seed.name.trim() || 'Advogado'
          : nomePadraoEscritorio(seed.name)
      let oid = officeId

      if (!oid) {
        const { officeId: created, error: createErr } = await criarEscritorioParaDono(
          supabase,
          { ...seed, office_name: nome },
          {
            tipo_atuacao: tipo,
            onboarding_escritorio_concluido: true,
          },
        )
        if (createErr || !created) {
          setError(createErr || 'Não foi possível criar o escritório.')
          return
        }
        oid = created
        setOfficeId(created)
      } else {
        // Escritório já existe (criado no registro). Só persiste a escolha.
        const { error: err } = await aplicarTipoAtuacao(supabase, {
          officeId: oid,
          lawyerId: seed.id,
          tipo,
          onboardingConcluido: true,
          officePatch: { nome },
          nomeAdvogado: seed.name,
        })
        if (err) {
          setError(err)
          return
        }
      }

      // TODO-INTEGRACAO: escolha de plano volta aqui quando os pagamentos estiverem ativos.
      // O trial/plano padrão já gravado no cadastro permanece; não há etapa de plano.
      await supabase.from('lawyers').update({ onboarding_done: true }).eq('id', seed.id)
      try {
        localStorage.setItem(OFFICE_STORAGE_KEY, oid)
      } catch {
        /* ignore */
      }
      emitOfficeUpdated()
      emitProfileUpdated()
      showToast(
        tipo === 'autonomo'
          ? 'Escritório autônomo criado. Você pode completar o perfil em Configurações.'
          : 'Escritório criado. O nome pode ser alterado em Configurações.',
        'ok',
      )
      irParaApp()
    } catch (e) {
      console.error('[onboarding] escolher', e)
      setError('Não foi possível salvar o escritório. Tente novamente.')
    } finally {
      setSaving(false)
    }
  }

  if (loading || !seed) {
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
      saving={saving}
      error={error}
      precisaTermos={precisaTermos}
      aceitouTermos={aceitouTermos}
      onAceitarTermos={setAceitouTermos}
      onEscolher={(tipo) => void escolher(tipo)}
    />
  )
}
